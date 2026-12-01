import { isEmoji } from "./emoji.ts";
import { normalizeUrl, validSubscriptionLink, type Calendar } from "./sources.ts";

export interface WebEdit { id: string; command: unknown }
export interface EditReceipt { id: string; status: "saved" | "removed" | "changed" | "invalid"; duplicate?: true }
export interface EditState { revision: string; receipts: EditReceipt[]; lastRemoval?: string }

export function validEditState(web: EditState): boolean {
  return typeof web?.revision === "string" && !!web.revision && Array.isArray(web.receipts) &&
    (web.lastRemoval === undefined || typeof web.lastRemoval === "string") &&
    web.receipts.every(item => item && /^[a-f0-9]{32}$/.test(item.id) &&
      (item.duplicate === undefined || item.duplicate === true) && ["saved", "removed", "changed", "invalid"].includes(item.status));
}

// The revision identifies one ordered list, including each feed's settings. It
// carries no information about subscription URLs and is not an access credential.
export function newRevision(): string {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}

export function editorFields(calendar: Calendar) {
  return {
    name: calendar.name, emoji: calendar.emoji || "auto", private_front: !!calendar.privateFront,
    alerts: calendar.alerts, lead: calendar.lead === undefined ? "inherit" : String(calendar.lead),
    reminder_sound: calendar.visualOnly ? "silent" : "chime",
  };
}

function withFields(calendar: Calendar, fields: unknown): Calendar | null {
  if (!fields || typeof fields !== "object") return null;
  const {name, emoji, private_front, alerts, lead, reminder_sound} = fields as Record<string, unknown>;
  if (typeof name !== "string" || name.length > 12 || /[\x00-\x1f\x7f]/.test(name) ||
      (emoji !== "auto" && !isEmoji(emoji)) || typeof private_front !== "boolean" || typeof alerts !== "boolean" ||
      typeof lead !== "string" || !["inherit","0","1","2","5","10","15"].includes(lead) ||
      (reminder_sound !== "chime" && reminder_sound !== "silent")) return null;
  const entry = { ...calendar, name: name.trim(), alerts };
  if (isEmoji(emoji)) entry.emoji = emoji; else delete entry.emoji;
  if (private_front) entry.privateFront = true; else delete entry.privateFront;
  if (lead !== "inherit") entry.lead = Number(lead); else delete entry.lead;
  if (reminder_sound === "silent") entry.visualOnly = true; else delete entry.visualOnly;
  return entry;
}

export function applyWebEdit(calendars: Calendar[], web: EditState, command: unknown): EditReceipt["status"] | "duplicate" {
  if (!command || typeof command !== "object") return "invalid";
  const {version, action, expected, index, fields, url} = command as Record<string, unknown>;
  if (version !== 1 || typeof expected !== "string") return "invalid";
  if (action === "add") {
    if (typeof url !== "string" || !validSubscriptionLink(url)) return "invalid";
    const link = normalizeUrl(url);
    if (calendars.some(item => normalizeUrl(item.url) === link)) return "duplicate";
    // Independent additions can arrive together. A replay after a removal must not resubscribe the feed.
    if (expected !== (web.lastRemoval || "initial")) return "changed";
    const entry = withFields({url: link, name: "", alerts: true}, fields);
    if (!entry) return "invalid";
    calendars.push(entry);
    return "saved";
  }
  if (typeof index !== "number" || !Number.isSafeInteger(index)) return "invalid";
  if (expected !== web.revision || index < 0 || index >= calendars.length) return "changed";
  if (action === "remove") {
    calendars.splice(index, 1);
    return "removed";
  }
  if (action !== "save") return "invalid";
  const entry = withFields(calendars[index], fields);
  if (!entry) return "invalid";
  calendars[index] = entry;
  return "saved";
}
