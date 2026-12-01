import { normalizeUrl, type Calendar } from "./sources.ts";
import { isEmoji } from "./emoji.ts";
import { applyWebEdit, newRevision, validEditState, type EditReceipt, type EditState, type WebEdit } from "./calendar-edits.ts";

type Values = Record<string, unknown> | null;
export interface LegacyImport {
  id: string;
  values: Record<string, unknown>;
}
type StorageAccess = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// Kept separately from the disposable event cache. The firmware provides one editable
// set of fields at a time, so the app saves the complete list on the bar.
const KEY = "calendar.list.v1";
/** A feed can be present both in an old numbered slot and independently in the editor. */
interface NumberedSlot extends Calendar {
  alsoInEditor?: true;
}
interface SavedList {
  calendars: Calendar[];
  numbered: NumberedSlot[];
  lastEdit: string;
  importedSlots?: string;
  web?: EditState;
  keepRemoved?: true;
}

function calendar(value: unknown): Calendar | null {
  if (!value || typeof value !== "object") return null;
  const fields = value as Record<string, unknown>;
  const url = typeof fields.url === "string" ? normalizeUrl(fields.url) : "";
  if (!url) return null;
  const entry: Calendar = { url, name: typeof fields.name === "string" ? fields.name.trim() : "", alerts: fields.alerts !== false };
  if (isEmoji(fields.emoji)) entry.emoji = fields.emoji;
  if (fields.private_front === true) entry.privateFront = true;
  if (typeof fields.lead === "string" && ["0", "1", "2", "5", "10", "15"].includes(fields.lead)) entry.lead = +fields.lead;
  if (fields.reminder_sound === "silent") entry.visualOnly = true;
  return entry;
}

/** Existing setup fields, in numeric order, including settings saved before the editor existed. */
export function numberedCalendars(values: Values): Calendar[] {
  if (!values) return [];
  const keys = Object.keys(values).filter((key) => /^calendar_[1-9]\d*$/.test(key));
  keys.sort((a, b) => Number(a.slice(9)) - Number(b.slice(9)));
  const entries: Calendar[] = [];
  for (const key of keys) {
    const entry = calendar(values[key]);
    if (entry && !entries.some((item) => item.url === entry.url)) entries.push(entry);
  }
  return entries;
}

function upsert(list: Calendar[], entry: Calendar): void {
  const index = list.findIndex((item) => item.url === entry.url);
  if (index < 0) list.push(entry);
  else list[index] = entry;
}

function isCalendar(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.url === "string" && item.url.length > 0 && typeof item.name === "string" && typeof item.alerts === "boolean";
}

/** Only startup and an explicit hold of OK submit the editor. A background read can safely
 * pick up numbered settings without acting on a partially edited form. */
export function readCalendarList(values: Values, storage: StorageAccess, submit: boolean, legacy: LegacyImport | null = null, edit?: WebEdit) {
  const original = numberedCalendars(values);
  let raw: string | null;
  let saved: SavedList;
  try {
    raw = storage.getItem(KEY);
    saved = raw === null ? { calendars: original, numbered: original, lastEdit: "" } : JSON.parse(raw);
    if (!Array.isArray(saved.calendars) || !saved.calendars.every(isCalendar) ||
        !Array.isArray(saved.numbered) || !saved.numbered.every(isCalendar) || typeof saved.lastEdit !== "string" ||
        (saved.web !== undefined && !validEditState(saved.web))) {
      throw new Error();
    }
    // A 0.3.0 snapshot has no ownership flag. Its last Add identifies one known editor feed.
    if (saved.numbered.length && saved.lastEdit.startsWith('["save",')) {
      const [, lastEntry] = JSON.parse(saved.lastEdit);
      const slot = saved.numbered.find((item) => item.url === lastEntry?.url);
      if (slot) slot.alsoInEditor = true;
    }
  } catch {
    return { calendars: original, message: "Can't read calendar list", ok: false };
  }
  if (!values && !edit && !saved.web) return { calendars: saved.calendars, message: "", ok: true };

  // Only a change in a numbered field should reapply it. In particular, an unchanged
  // original slot must not bring back a calendar the editor removed on a previous run.
  const importing = legacy !== null && legacy.id !== saved.importedSlots;
  const slotValues = importing ? legacy.values : values || {};
  const numbered = importing ? numberedCalendars(slotValues) : original;
  // Once the firmware schema no longer contains slots, the saved list is authoritative.
  // A removed field definition is different from the user explicitly clearing its value.
  const hasSlots = Object.keys(slotValues).some((key) => /^calendar_[1-9]\d*$/.test(key));
  const calendars = hasSlots ? saved.calendars.filter((item) =>
    !saved.numbered.some((old) => old.url === item.url && !old.alsoInEditor) || numbered.some((entry) => entry.url === item.url))
    : saved.calendars.slice();
  const slots: NumberedSlot[] = [];
  for (const entry of numbered) {
    const old = saved.numbered.find((item) => item.url === entry.url);
    const existing = calendars.find((item) => item.url === entry.url);
    // A newly populated slot can point to a feed the editor already owns.
    slots.push(old?.alsoInEditor || (!old && existing) ? { ...entry, alsoInEditor: true } : { ...entry });
    if (old ? old.name !== entry.name || old.alerts !== entry.alerts : !existing) {
      upsert(calendars, { ...existing, ...entry });
    }
  }

  let lastEdit = saved.lastEdit;
  let message = "";
  const editor = values?.manage_calendars as Record<string, unknown> | undefined;
  const entry = calendar(editor);
  const addReceipt = editor?.action === "save" && entry ? JSON.stringify(["save", entry]) : "";
  const heldRemoval = saved.keepRemoved && (!values || addReceipt === saved.lastEdit);
  if (submit && values) {
    const action = editor?.action;
    const editing = action === "save" || action === "remove";
    // A saved form stays filled in across launches. A repeated submission is idempotent.
    if (action !== "list") lastEdit = editing && entry ? JSON.stringify([action, action === "save" ? entry : entry.url]) : "";
    if (editing && !entry) message = "Enter an iCal link";
    if (entry && editing) {
      const slot = slots.find((item) => item.url === entry.url);
      if (action === "save") {
        if (slot) slot.alsoInEditor = true;
        // Older versions could remember this Add even after a numbered edit removed its feed.
        if (lastEdit !== saved.lastEdit || (!heldRemoval && !calendars.some((item) => item.url === entry.url))) {
          upsert(calendars, entry);
          message = savedCount(calendars);
        }
      } else if (lastEdit !== saved.lastEdit) {
        if (slot) delete slot.alsoInEditor;
        const index = calendars.findIndex((item) => item.url === entry.url);
        if (index >= 0) {
          calendars.splice(index, 1);
          message = savedCount(calendars);
        } else message = "Calendar not found";
      }
    }
  }
  let web = saved.web || {revision: newRevision(), receipts: []};
  let keepRemoved = heldRemoval && lastEdit === saved.lastEdit;
  if (JSON.stringify(calendars) !== JSON.stringify(saved.calendars)) {
    web = { ...web, revision: newRevision() };
    const remaining = new Set(calendars.map(item => item.url));
    if (saved.calendars.some(item => !remaining.has(item.url))) web.lastRemoval = web.revision;
  }
  if (edit && !web.receipts.some(receipt => receipt.id === edit.id)) {
    const formUrl = addReceipt ? entry?.url : undefined;
    const formFeedPresent = formUrl && calendars.some(item => item.url === formUrl);
    const status = applyWebEdit(calendars, web, edit.command);
    // Only suppress the unchanged Add that could resurrect the feed just removed.
    // If the current form is viewing the list, a future Add is a new decision.
    if (status === "removed" && formFeedPresent && !calendars.some(item => item.url === formUrl)) {
      lastEdit = addReceipt;
      keepRemoved = true;
    } else if (status === "removed" && !values) keepRemoved = true;
    const receipt: EditReceipt = status === "duplicate" ? {id: edit.id, status: "saved", duplicate: true} : {id: edit.id, status};
    web = {...web, receipts: [...web.receipts.slice(-31), receipt]};
    if (status === "removed" || status === "saved") web.revision = newRevision();
    if (status === "removed") web.lastRemoval = web.revision;
  }
  const nextList: SavedList = { calendars, numbered: hasSlots ? slots : saved.numbered, lastEdit, web };
  if (keepRemoved) nextList.keepRemoved = true;
  if (importing) nextList.importedSlots = legacy.id;
  else if (saved.importedSlots) nextList.importedSlots = saved.importedSlots;
  const next = JSON.stringify(nextList);
  if (next !== raw) {
    try {
      storage.setItem(KEY, next);
    } catch {
      // Firmware updates its in-memory dictionary before flushing it to disk.
      // Restore the last acknowledged value so a later event-cache write cannot commit this failed edit.
      try {
        if (raw === null) storage.removeItem(KEY);
        else storage.setItem(KEY, raw);
      } catch { /* The device can still be full. */ }
      return { calendars: saved.calendars, message: "Calendar list not saved", ok: false };
    }
  }
  return { calendars, message, ok: true, web };
}

function savedCount(calendars: Calendar[]): string {
  return `${calendars.length} calendar${calendars.length === 1 ? "" : "s"} saved`;
}
