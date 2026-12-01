import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { calendarDirectory, directoryText } from "../src/calendar-directory.ts";
import { configFrom } from "../src/config.ts";
import { IcsParser } from "../src/ics/parse.ts";
import { LineReader } from "../src/ics/text.ts";
import { lastCalendarPage, savedCalendarsFrame } from "../src/screens.ts";
import type { SourceState } from "../src/store.ts";

test("the settings expose list, add and remove without legacy fields", () => {
  const {fields} = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(fields).filter(k => /^calendar_\d+$/.test(k)), []);
  assert.deepEqual(fields.manage_calendars.fields.action.options.map((o: {value:string}) => o.value), ["none","list","save","remove"]);
});

test("calendar names are taken from the calendar itself, including folded and localized titles", () => {
  const parse = (lines: string[]) => {
    const parser = new IcsParser({from: 0, to: 1});
    const reader = new LineReader(parser.line, parser.wanted);
    reader.push(["BEGIN:VCALENDAR", ...lines, "END:VCALENDAR"].join("\r\n")); reader.end();
    return parser.result.calendarName;
  };
  assert.equal(parse(["X-WR-CALNAME:Old", "name;LANGUAGE=en:Family", "  Calendar",
    "BEGIN:VTODO", "NAME:Task", "END:VTODO", "BEGIN:VEVENT", "SUMMARY:Private event", "END:VEVENT"]), "Family Calendar");
  assert.equal(parse(["X-WR-CALNAME:Family", "NAME:https://example.test/secret"]), "Family");
  assert.equal(parse(["BEGIN:VTODO", "NAME:Private task", "END:VTODO"]), undefined);
});

test("the directory lists every feed with no events, preserving named, untitled and unsynced calendars", () => {
  const sources = configFrom(null, [
    {url:"https://example.test/secret-a",name:"Work",alerts:true,emoji:"briefcase",privateFront:true},
    {url:"https://p01.icloud.com/secret-b",name:"",alerts:true},
    {url:"https://p01.icloud.com/secret-c",name:"",alerts:false},
  ]).sources;
  const states = [{calendarName:"Published"}, {calendarName:"Family"}] as SourceState[];
  const entries = calendarDirectory(sources, states);
  assert.deepEqual(entries.map(e => e.name), ["Work","Family","iCloud"]);
  const report = directoryText(entries);
  assert.match(report, /3 saved calendars\n1\. 💼 Work/);
  assert.match(report, /2\. Family \(iCloud\)\n3\. iCloud/);
  assert.doesNotMatch(report, /https?:|secret-|Published/);
  assert.equal(directoryText([]), "0 saved calendars\n");
});

test("rear list covers every page and never draws a private name on the front", () => {
  const entries = Array.from({length: 11}, (_,i) => ({name:"Feed " + (i+1),vendor:"apple" as const,emoji:"house" as const}));
  assert.equal(lastCalendarPage(entries.length),2);
  const pages = [0,1,2].map(page => savedCalendarsFrame(entries,page,17));
  const rows = pages.flat().filter(e => e.type === "text" && e.id.startsWith("cal_name"));
  assert.deepEqual(rows.map(e => e.type === "text" && e.text), entries.map((e,i) => (i+1) + ". " + e.name));
  assert.ok(pages.flat().every(e => e.display === "back"));
  assert.deepEqual(savedCalendarsFrame(entries,99,17), pages[2]);
  assert.ok(savedCalendarsFrame([],0,17).some(e => e.id === "cal_empty"));
  assert.ok(savedCalendarsFrame(entries.slice(0,1),0,17).some(e => e.id === "cal_count" && e.type === "text" && e.text === "1"));
});
