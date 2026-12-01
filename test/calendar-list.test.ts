import assert from "node:assert/strict";
import { test } from "node:test";
import { readCalendarList } from "../src/calendar-list.ts";
import { configFrom } from "../src/config.ts";

function storage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}

const emptySlots = { calendar_1: { url: "" }, calendar_2: { url: "" }, calendar_3: { url: "" } };

test("removing slot definitions retains active feeds and does not restore a previously removed one", () => {
  const store = storage();
  const old = { calendar_1: {url: "demo/apple", name: "Home"}, calendar_2: {url: "demo/google", name: "Work"} };
  const remove = {action: "remove", url: "demo/apple"};
  readCalendarList({...old, manage_calendars: remove}, store, true);
  const show = {manage_calendars: {action: "list", url: "demo/unused"}};
  const result = readCalendarList(show, store, true);
  assert.deepEqual(result.calendars.map(c => c.name), ["Work"]);
  assert.equal(result.message, "");
  assert.deepEqual(readCalendarList(show, store, true, {id: "upgrade", values: old}).calendars, result.calendars);
  assert.deepEqual(readCalendarList(show, store, false).calendars, result.calendars);
});

test("the installer handoff imports slot-only settings with no prior list and cannot replay after removal", () => {
  const store = storage();
  const transfer = {id: "first", values: {calendar_1: { url: "webcal://example.org/first", name: "Home", alerts: false },
    calendar_2: { url: "https://example.org/first" }, calendar_3: {url: "demo/google", name: "Work"}}};
  const show = {manage_calendars: {action: "list"}};
  assert.deepEqual(readCalendarList(show, store, true, transfer).calendars.map(c => [c.name, c.alerts]), [["Home",false],["Work",true]]);
  const remove = {manage_calendars: {action:"remove",url:"demo/google"}};
  assert.equal(readCalendarList(remove, store, true).calendars.length,1);
  assert.equal(readCalendarList(show, store, true, transfer).calendars.length,1);
  assert.equal(readCalendarList(null, store, false).calendars.length,1);
});

test("a saved Add recovers a missing calendar on launch with all numbered slots empty", () => {
  const store = storage();
  const entry = { url: "https://example.org/home.ics", name: "Home", alerts: true, emoji: "house" };
  const values = { ...emptySlots, manage_calendars: { ...entry, url: "webcal://example.org/home.ics", action: "save" } };
  // Version 0.3.0 could remember a completed Add after clearing its copy in a numbered slot.
  store.setItem("calendar.list.v1", JSON.stringify({
    calendars: [], numbered: [], lastEdit: JSON.stringify(["save", entry]),
  }));
  const recovered = readCalendarList(values, store, true);
  assert.equal(recovered.message, "1 calendar saved");
  assert.deepEqual(recovered.calendars, [entry]);
  assert.deepEqual(configFrom(values, recovered.calendars).sources.map(s => s.url), [entry.url]);
  assert.deepEqual(readCalendarList(null, store, false).calendars, [entry]);
  assert.deepEqual(readCalendarList(values, store, true), { calendars: [entry], message: "", ok: true, web: recovered.web });
});

test("clearing numbered slots keeps every calendar added through the editor exactly once", () => {
  const store = storage();
  const original = {
    calendar_1: { url: "demo/apple", name: "Home" }, calendar_2: { url: "demo/google", name: "Work" },
    calendar_3: { url: "demo/other", name: "Old" },
  };
  const editor = (url: string, name: string, emoji: string) => ({ action: "save", url, name, emoji, alerts: false });
  const home = editor("demo/apple", "Personal", "house");
  const work = editor("demo/google", "Office", "briefcase");
  readCalendarList({ ...original, manage_calendars: home }, store, true);
  readCalendarList({ ...original, manage_calendars: work }, store, true);
  const cleared = { ...emptySlots, manage_calendars: { action: "none" } };
  const feeds = readCalendarList(cleared, store, false).calendars;
  assert.deepEqual(feeds.map(s => [s.name, s.alerts, s.emoji]), [["Personal", false, "house"], ["Office", false, "briefcase"]]);
  assert.deepEqual(readCalendarList(cleared, store, true).calendars, feeds);
  assert.equal(readCalendarList({ ...cleared, manage_calendars: { ...home, action: "remove" } }, store, true).calendars.length, 1);
});

test("a numbered copy added later can be cleared without removing an editor calendar", () => {
  const store = storage();
  const values = { ...emptySlots, manage_calendars: { action: "save", url: "demo/apple", name: "Home" } };
  const saved = readCalendarList(values, store, true).calendars;
  const numberedCopy = { ...values, calendar_1: { url: "demo/apple", name: "" }, manage_calendars: { action: "none" } };
  assert.deepEqual(readCalendarList(numberedCopy, store, true).calendars, saved);
  assert.deepEqual(readCalendarList(emptySlots, store, false).calendars, saved);
});

test("an upgrade remembers an older editor add when the numbered copy is cleared and the form changes", () => {
  const store = storage();
  const home = { url: "https://example.org/home.ics", name: "Home", alerts: false };
  store.setItem("calendar.list.v1", JSON.stringify({
    calendars: [home], numbered: [{ ...home, alerts: true }], lastEdit: JSON.stringify(["save", home]),
  }));
  const values = { ...emptySlots, manage_calendars: { action: "save", url: "demo/google", name: "Work" } };
  assert.deepEqual(readCalendarList(values, store, true).calendars.map(s => s.name), ["Home", "Work"]);
});

test("the settings editor can grow from zero to twelve, update one feed and remove every feed", () => {
  const store = storage();
  const edit = (action: string, url: string, name = "", alerts = true) =>
    readCalendarList({ manage_calendars: { action, url, name, alerts } }, store, true);
  assert.deepEqual(readCalendarList({}, store, true).calendars, []);
  for (let n = 1; n <= 12; n++) {
    const result = edit("save", `webcal://example.org/${n}.ics`, `Feed ${n}`, n % 2 === 0);
    assert.equal(result.ok, true);
    assert.equal(result.calendars.length, n);
  }
  const updated = edit("save", "https://example.org/7.ics", "Work", true);
  assert.equal(updated.calendars.length, 12);
  assert.deepEqual(updated.calendars[6], { url: "https://example.org/7.ics", name: "Work", alerts: true });
  assert.deepEqual(readCalendarList(null, store, false).calendars, updated.calendars);
  assert.deepEqual(edit("save", "https://example.org/7.ics", "Work", true).calendars, updated.calendars);
  for (let n = 1; n <= 12; n++) {
    assert.equal(edit("remove", `https://example.org/${n}.ics`).calendars.length, 12 - n);
  }
  assert.deepEqual(readCalendarList({}, store, true).calendars, []);
});

test("upgrades keep numbered calendars, apply edits once, and track later changes in the original fields", () => {
  const store = storage();
  const original = {
    calendar_1: { url: "demo/apple", name: "Personal", alerts: false },
    calendar_3: { url: "demo/google", name: "Work", alerts: true },
  };
  const remove = { action: "remove", url: "https://demo/apple" };
  const values = { ...original, manage_calendars: remove };
  assert.equal(readCalendarList(values, store, false).calendars.length, 2); // unsent web form
  assert.equal(readCalendarList(values, store, true).calendars.length, 1);
  assert.equal(readCalendarList(values, store, true).calendars.length, 1); // restart with the same form
  const renamed = { ...values, calendar_1: { ...original.calendar_1, name: "Home" } };
  const result = readCalendarList(renamed, store, true);
  const sources = configFrom(renamed, result.calendars).sources;
  assert.deepEqual(sources.map((s) => [s.index, s.name, s.vendor, s.alerts]), [
    [0, "Work", "google", true], [1, "Home", "apple", false],
  ]);
  const cleared = { ...renamed, calendar_3: { url: "" }, manage_calendars: { action: "none" } };
  assert.deepEqual(readCalendarList(cleared, store, true).calendars.map((s) => s.name), ["Home"]);
  assert.equal(readCalendarList({ ...cleared, manage_calendars: remove }, store, true).calendars.length, 0);
});

test("a failed save keeps the prior list, can be retried, and an unreadable list is never overwritten", () => {
  const store = storage();
  const values = (url: string) => ({ manage_calendars: { action: "save", url } });
  const old = readCalendarList(values("demo/apple"), store, true);
  const failing = { ...store, setItem: (key: string, value: string) => {
    store.setItem(key, value); // On the bar the in-memory value changes before the write can fail.
    throw new Error("storage full");
  } };
  const failed = readCalendarList(values("demo/proton"), failing, true);
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.calendars, old.calendars);
  assert.deepEqual(readCalendarList(null, store, false).calendars, old.calendars);
  assert.equal(readCalendarList(values("demo/proton"), store, true).calendars.length, 2);
  let writes = 0;
  const broken = { ...store, getItem: () => "broken", setItem: () => { writes++; } };
  assert.equal(readCalendarList(values("demo/apple"), broken, true).ok, false);
  assert.equal(writes, 0);
});
