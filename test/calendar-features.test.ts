import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mergeAgenda, type Instance } from "../src/agenda.ts";
import { currentAlert, nextAlertAt, receiptKeys } from "../src/alerts.ts";
import { readCalendarList } from "../src/calendar-list.ts";
import { EMOJI, type Emoji } from "../src/emoji.ts";
import { calendarView, logoXpm } from "../src/logos.ts";
import { backFrame, frontFrame } from "../src/screens.ts";
import { buildTimeline, eventPage, homeScroll, PICK_Y, timelineFrame } from "../src/timeline.ts";

const MIN = 60000;
const day = Date.UTC(2026, 10, 30);
const start = day + 10 * 60 * MIN;
const event: Instance = { start, end: start + 40 * MIN, source: 0, title: "Private appointment", uid: "one",
  location: "Room 12", allDay: false, free: false };
const calendars = [
  { vendor: "apple", emoji: "heart", privateFront: false, alerts: true, lead: 5 },
  { vendor: "apple", emoji: "house", privateFront: true, alerts: true, lead: 15, visualOnly: true },
] as const;

test("the v0.2 saved editor is idempotent, and legacy name changes preserve new settings", () => {
  const base = { url: "https://example.test/a", name: "Old", alerts: true };
  const data = new Map([["calendar.list.v1", JSON.stringify({ calendars: [base], numbered: [base],
    lastEdit: JSON.stringify(["save", base]) })]]);
  const storage = { getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
  const defaults = { ...base, action: "save", private_front: false, emoji: "auto", lead: "inherit", reminder_sound: "chime" };
  const run = (form: object, numbered = base) => readCalendarList({ calendar_1: numbered, manage_calendars: form }, storage, true);
  assert.equal(run(defaults).message, "");
  const form = { ...defaults, emoji: "house", private_front: true, lead: "0", reminder_sound: "silent" };
  const custom = { ...base, emoji: "house", privateFront: true, lead: 0, visualOnly: true };
  assert.deepEqual(run(form).calendars, [custom]);
  const changed = { ...base, name: "Renamed", alerts: false };
  assert.deepEqual(run(form, changed).calendars, [{ ...custom, ...changed }]);
  assert.deepEqual(readCalendarList(null, storage, false).calendars, [{ ...custom, ...changed }]);
  assert.deepEqual(run(defaults, changed).calendars, [base]);
});

test("all twelve picker labels have distinct full and compact silhouettes on a grayscale display", () => {
  const doc = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8"));
  const choices = doc.fields.manage_calendars.fields.emoji.options.map((o: {value: string}) => o.value);
  assert.deepEqual(choices, ["auto", ...Object.keys(EMOJI)]);
  const full = new Set<string>(), compact = new Set<string>();
  for (const id of Object.keys(EMOJI) as Emoji[]) {
    const glyph = EMOJI[id];
    for (const [rows, size] of [[glyph.rows, 8], [glyph.compact, 4]] as const) {
      assert.equal(rows.length, size, id);
      assert.ok(rows.every(row => row.length === size && /^[ awk]+$/.test(row)), id);
      const shades = rows.join("/").replace(/[^ /]/g, (ink) => {
        const rgb = glyph.colors[ink as keyof typeof glyph.colors].slice(1).match(/../g)!.map(hex => parseInt(hex, 16));
        return String(Math.round((0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 85));
      });
      (size === 8 ? full : compact).add(shades);
    }
    assert.deepEqual(logoXpm("apple", 17, id).split("\n").slice(-8), glyph.rows);
  }
  assert.deepEqual([full.size, compact.size], [12, 12]);
});

test("public and private copies share one card, chime at the audible lead, and share dismissal after reordering", () => {
  const copy = { ...event, source: 1, uid: "two" };
  const [shared] = mergeAgenda([[event], [copy]]);
  const settings = { sources: calendars, lead: 2, atStart: true };
  const at = (minutes: number, dismissed: string[] = []) => currentAlert([shared], start + minutes * MIN, settings, dismissed);
  assert.equal(at(-16), null);
  assert.equal(at(-15)?.audible, false);
  assert.equal(at(-5)?.audible, true);
  assert.equal(at(-15)?.key, at(-5)?.key);
  assert.equal(at(0)?.kind, "now");
  assert.equal(at(0)?.audible, true);
  assert.equal(nextAlertAt([shared], start - 20 * MIN, settings), start - 15 * MIN);
  assert.equal(nextAlertAt([shared], start - 12 * MIN, settings), start - 5 * MIN);
  const receipts = receiptKeys("soon", copy);
  assert.equal(at(-5, receipts), null);
  assert.equal(at(0, receipts), null);
  assert.equal(currentAlert([event], start, settings, receipts), null);
  const rules = { ...settings, sources: [{ alerts: false }, { alerts: true, lead: 0, visualOnly: true }] };
  assert.equal(currentAlert([shared], start - MIN, rules, []), null);
  assert.equal(currentAlert([shared], start, rules, [])?.audible, false);
  assert.equal(currentAlert([event], start, rules, []), null);
  assert.equal(currentAlert([shared], start, { ...rules, atStart: false }, []), null);
  assert.equal(currentAlert([shared], start - MIN, { ...settings, sources: [true, false] }, [])?.audible, true);
});

test("every outward view conceals private titles, emoji and provider colors, and the rear keeps the details", () => {
  const [shared] = mergeAgenda([[event], [{ ...event, source: 1, uid: "copy" }]]);
  const base = { now: start, offset: 0, vendors: calendars, configured: true, loaded: true, toast: "",
    current: null, next: null, alert: null, agenda: [shared], browsed: null };
  const lock = logoXpm("other", 30, "lock");
  for (const mode of ["soon", "now", "browse"] as const) {
    const state = mode === "browse" ? { ...base, browsed: shared } :
      { ...base, alert: { kind: mode, key: "once", instance: shared } };
    const frame = frontFrame(state).elements;
    assert.equal(frame.find(e => e.id === "logo")?.data, lock);
    assert.ok(!JSON.stringify(frame).includes(event.title));
    assert.ok(frame.some(e => e.type === "text" && e.text.includes("Busy")));
  }
  const privateOnly = [{ ...calendars[0], privateFront: true }];
  const rear = backFrame({ ...base, vendors: privateOnly, showAllDay: true, updated: start, notice: "" });
  assert.equal(rear.find(e => e.id === "b_g0")?.data, logoXpm("apple", 30, "heart"));
  assert.equal(rear.find(e => e.id === "b_n0")?.text, event.title);
  const sharedRear = backFrame({ ...base, showAllDay: true, updated: start, notice: "" });
  assert.equal(sharedRear.find(e => e.id === "b_g0")?.data, logoXpm("apple", 30, "house"));
  const allDay = { ...shared, start: day, end: day + 86400000, allDay: true };
  buildTimeline({ agenda: [allDay, shared], vendors: calendars, marks: true, allDay: true, days: 7, dayStart: day, offset: 0 });
  const label = (pos: number) => timelineFrame(pos, start, true).want.map(w => w.make());
  const frames = [...label(homeScroll(start) + 3), ...label(homeScroll(day) - 6), ...eventPage(shared, start, calendars, 0, day, true)];
  assert.ok(frames.some(e => e.id === "a0t" && e.text === "BUSY"));
  assert.ok(frames.some(e => e.id === "p0l0" && e.text === "BUSY"));
  assert.ok(frames.some(e => e.id === "ql" && e.text === "BUSY"));
  const payload = JSON.stringify(frames).toLowerCase();
  for (const secret of [event.title, "Room 12", "#F48C64", "#FF6580", "#5a3640"]) assert.ok(!payload.includes(secret.toLowerCase()));
  assert.equal(calendarView(event, calendars, "front", 0).icon, "lock");
  assert.equal(calendarView(event, calendars, "front", start + MIN).icon, "heart");
});

test("a later audible deadline can interrupt a different calendar's outstanding visual reminder", () => {
  const first = { ...event, source: 1 };
  const second = { ...event, uid: "second", start: start + 3 * MIN, end: start + 40 * MIN };
  const settings = { sources: calendars, lead: 5, atStart: true };
  const upcoming = [first, second];
  assert.equal(currentAlert(upcoming, start - 3 * MIN, settings, [])?.instance, first);
  const due = currentAlert(upcoming, start - 2 * MIN, settings, []);
  assert.equal(due?.instance, second);
  assert.equal(due?.audible, true);
  assert.equal(currentAlert(upcoming, start - 2 * MIN, { ...settings, sound: false }, [])?.audible, false);
  assert.equal(currentAlert(upcoming, start - MIN, settings, receiptKeys("soon", second))?.instance, first);
});

test("a single assigned calendar shows its marker in timeline rows and details", () => {
  const style = [calendars[0]];
  const allDay = { ...event, allDay: true, start: day, end: day + 86400000 };
  buildTimeline({ agenda: [allDay, event], vendors: style, marks: false, allDay: true, days: 7, dayStart: day, offset: 0 });
  const frame = (pos: number) => timelineFrame(pos, start, true).want.map(w => w.make());
  const header = frame(homeScroll(start) + PICK_Y).find(el => el.id === "p0t");
  assert.ok(String(header?.data).includes(EMOJI.heart.colors.a));
  assert.ok(frame(homeScroll(day) - 6).some(el => el.id === "a0m"));
  assert.ok(eventPage(event, start, style, 0, day, false).some(el => el.id === "qi"));
});
