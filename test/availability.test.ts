import assert from "node:assert/strict";
import { test } from "node:test";
import { instancesOf, mergeAgenda, type Instance } from "../src/agenda.ts";
import { commonCoverage, nextFreeBlock } from "../src/availability.ts";
import { configFrom } from "../src/config.ts";
import { IcsParser } from "../src/ics/parse.ts";
import { ZoneResolver } from "../src/ics/tz.ts";
import { backFrame, freeFrame } from "../src/screens.ts";

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const mon = Date.UTC(2026, 10, 30);
const at = (hour: number, minute = 0) => mon + hour * HOUR + minute * MIN;
const utc = new ZoneResolver({}, "", 0, "UTC");
const hours = configFrom(null).hours;
function event(start: number, end: number, extra: Partial<Instance> = {}): Instance {
  return { start, end, source: 0, uid: String(start), title: "Design review", location: "", allDay: false, free: false, ...extra };
}
function opening(events: Instance[], now = at(9), minimum = 30, coverage = Infinity) {
  return nextFreeBlock(mergeAgenda([events]), now, { ...hours, minimum }, utc, coverage);
}
function range(a: ReturnType<typeof opening>) { return a.kind === "block" ? [a.start, a.end, a.boundary] : a.kind; }

test("editable weekdays and hours have weekday 9–5 defaults and handle an overnight shift", () => {
  assert.deepEqual(hours, { days: [false, true, true, true, true, true, false], start: 540, end: 1020, minimum: 30 });
  const custom = configFrom({ availability: { sat: true, mon: false, start: "22:00:00", end: "06:15", minimum: "60" } }).hours;
  assert.deepEqual([custom.days[1], custom.days[6], custom.start, custom.end, custom.minimum], [false, true, 1320, 375, 60]);
  const sunday = at(2) + 6 * DAY;
  assert.deepEqual(range(nextFreeBlock([], sunday, custom, utc, Infinity)), [sunday, at(6, 15) + 6 * DAY, "workday"]);
  assert.equal(nextFreeBlock([], at(9), { ...hours, days: Array(7).fill(false) }, utc, 0).kind, "settings");
  assert.equal(nextFreeBlock([], at(9), { ...hours, end: 540 }, utc, 0).kind, "settings");
});

test("overlaps and back-to-back meetings span feeds, and exact 30- and 60-minute openings qualify", () => {
  const events = [event(at(8), at(9, 15)), event(at(9), at(10), { source: 1 }), event(at(10), at(10, 30)),
    event(at(11), at(12)), event(at(12, 10), at(12, 50), { free: true }), event(at(13), at(17))];
  assert.deepEqual(range(opening(events)), [at(10, 30), at(11), "meeting"]);
  assert.deepEqual(range(opening(events, at(9), 60)), [at(12), at(13), "meeting"]);
  assert.deepEqual(range(opening(events, at(10, 30) + 1)), [at(12), at(13), "meeting"]);
  assert.deepEqual(range(opening([event(at(9, 15), at(9, 15))])), [at(9), at(17), "workday"]);
  const duplicate = [event(at(9), at(11)), event(at(9), at(15), { source: 1, free: true })];
  assert.deepEqual(range(opening(duplicate)), [at(11), at(17), "workday"]);
});

test("busy all-day events reserve their dates even with agenda rows hidden, and free events and weekends stay open or skipped", () => {
  const allDay = event(mon, mon + DAY, { allDay: true });
  assert.deepEqual(range(opening([allDay])), [at(9) + DAY, at(17) + DAY, "workday"]);
  assert.deepEqual(range(opening([{ ...allDay, free: true }])), [at(9), at(17), "workday"]);
  assert.deepEqual(range(opening([], at(16, 45) + 4 * DAY)), [at(9) + 7 * DAY, at(17) + 7 * DAY, "workday"]);
  assert.equal(opening([event(mon, mon + 8 * DAY, { allDay: true })]).kind, "none");
});

test("coverage distinguishes a verified block, its known lower bound, and unknown availability", () => {
  const checked = { key: "a", updated: at(8, 58), coveredThrough: at(11), error: "", knownUntil: 0, instances: [] };
  assert.equal(commonCoverage([checked, { ...checked, coveredThrough: at(10) }], at(9), 10), at(10));
  for (const state of [{ ...checked, updated: 0 }, { ...checked, updated: at(7) }, { ...checked, error: "offline" },
    { ...checked, coveredThrough: undefined }, { ...checked, coveredThrough: 0 }]) {
    assert.equal(commonCoverage([checked, state], at(9), 10), 0);
  }
  assert.equal(opening([], at(9), 30, at(9, 29)).kind, "unknown");
  assert.deepEqual(range(opening([], at(9), 30, at(9, 45))), [at(9), at(9, 45), "coverage"]);
  const meeting = event(at(9, 45), at(10, 10), { title: "Confidential client" });
  const free = opening([meeting], at(9), 30, at(10));
  assert.deepEqual(range(free), [at(9), at(9, 45), "meeting"]);
  assert.deepEqual(freeFrame(free, at(9), 0).map(e => e.text), ["FREE 45m", "UNTIL 09:45"]);
  const back = backFrame({ now: at(9), offset: 0, vendors: [], showAllDay: true, updated: at(9), notice: "",
    agenda: [meeting], browsed: null, availability: free });
  assert.ok(back.find(e => e.id === "b_free")?.text.includes("09:00-09:45 / Confidential client"));
  assert.ok(back.find(e => e.id === "b_free")!.y < back.find(e => e.id === "b_n0")!.y);
  assert.deepEqual(freeFrame(opening([event(at(9), at(10))]), at(9), 0).map(e => e.text), ["FREE AT 10:00", "TODAY 7h"]);
  assert.ok(freeFrame(opening([], at(9), 30, 0), at(9), 0).some(e => e.text === "UNKNOWN"));
});

test("working hours and all-day durations use the offset on each date across both daylight transitions", () => {
  for (const [month, day, beforeOffset, afterOffset, length] of [[2, 8, -480, -420, 23], [10, 1, -420, -480, 25]]) {
    const sunday = Date.UTC(2026, month, day);
    const zone = new ZoneResolver({}, "", beforeOffset, "Los Angeles");
    const fridayEvening = sunday - 2 * DAY + 18 * HOUR - beforeOffset * MIN;
    const monday = sunday + DAY;
    const block = nextFreeBlock([], fridayEvening, hours, zone, Infinity);
    assert.deepEqual(range(block), [monday + 9 * HOUR - afterOffset * MIN, monday + 17 * HOUR - afterOffset * MIN, "workday"]);
    assert.ok(block.kind === "block" && block.startOffset === afterOffset);
    const stamp = new Date(sunday).toISOString().slice(0, 10).replace(/-/g, "");
    const w = { from: sunday - DAY, to: sunday + 2 * DAY, barOffset: beforeOffset, barZone: "America/Los_Angeles" };
    const p = new IcsParser(w);
    for (const l of ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:day", "DTSTART;VALUE=DATE:" + stamp, "END:VEVENT", "END:VCALENDAR"]) p.line(l);
    const [allDay] = instancesOf(p.result, 0, w);
    assert.equal((allDay.end - allDay.start) / HOUR, length);
  }
});

test("cancelled series and detached cancellations leave the corresponding work hours free", () => {
  const window = { from: mon, to: mon + 7 * DAY, barOffset: 0 };
  const p = new IcsParser(window);
  const lines = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:a", "DTSTART:20261130T090000Z", "DURATION:PT1H",
    "RRULE:FREQ=DAILY;COUNT=3", "STATUS:CANCELLED", "END:VEVENT", "BEGIN:VEVENT", "UID:a", "RECURRENCE-ID:20261130T090000Z",
    "DTSTART:20261130T100000Z", "DURATION:PT1H", "END:VEVENT", "BEGIN:VEVENT", "UID:b", "DTSTART:20261130T090000Z",
    "DURATION:PT1H", "RRULE:FREQ=DAILY;COUNT=2", "END:VEVENT", "BEGIN:VEVENT", "UID:b", "RECURRENCE-ID:20261130T090000Z",
    "STATUS:CANCELLED", "END:VEVENT", "END:VCALENDAR"];
  for (const line of lines) p.line(line);
  const instances = instancesOf(p.result, 0, window);
  assert.deepEqual(instances.map(i => i.start), [at(9) + DAY]);
  assert.deepEqual(range(opening(instances)), [at(9), at(17), "workday"]);
});

test("a limited or unsupported recurrence cannot certify a gap in an otherwise complete feed", () => {
  const window = { from: mon, to: mon + 7 * DAY, barOffset: 0 };
  for (const rule of ["RRULE:FREQ=HOURLY", "RDATE:20261201T090000Z", "RRULE:FREQ=DAILY;COUNT=20000"]) {
    const p = new IcsParser(window);
    const start = rule.includes("20000") ? "20000101T090000Z" : "20261130T090000Z";
    for (const line of ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:a", "DTSTART:" + start, "DURATION:PT1H",
      rule, "END:VEVENT", "END:VCALENDAR"]) p.line(line);
    instancesOf(p.result, 0, window);
    assert.equal(p.result.complete, true);
    assert.equal(p.result.unexpanded, true, rule);
  }
});
