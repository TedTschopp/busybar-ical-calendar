import assert from "node:assert/strict";
import {test} from "node:test";
import {readCalendarList} from "../src/calendar-list.ts";
import {calendarDirectory, directoryText, editorDirectory} from "../src/calendar-directory.ts";
import {editorFields} from "../src/calendar-edits.ts";
import {configFrom} from "../src/config.ts";

function calendarStore() {
  const data = new Map<string, string>();
  return {getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => {data.set(key, value);},
    removeItem: (key: string) => {data.delete(key);}};
}
const id = (n: number) => n.toString(16).padStart(32, "0");
const native = (url: string) => ({manage_calendars: {action:"save", url, name:"Shared", emoji:"house", alerts:true}});
const addFields = editorFields({url:"", name:"", alerts:true});
const add = (n: number, url: string, expected = "initial", fields = addFields) =>
  ({id:id(n), command:{version:1, action:"add", expected, url, fields}});

test("add the first feed from the web, preserve its signed link, and acknowledge retries and equivalent links", () => {
  const store = calendarStore();
  const values = {manage_calendars:{action:"none", url:""}};
  const token = "private-token-".repeat(24);
  const path = "example.test/subscription/a%2Fb?key=" + token + "&x=%2B";
  const fields = {...addFields, name:" Family  ", emoji:"house", private_front:true, alerts:false, lead:"2", reminder_sound:"silent"};
  const command = add(1, "  webcal://" + path + "  ", "initial", fields);
  const saved = readCalendarList(values, store, false, null, command);
  assert.deepEqual(saved.calendars, [{url:"https://"+path, name:"Family", emoji:"house", privateFront:true, alerts:false, lead:2, visualOnly:true}]);
  assert.deepEqual(saved.web!.receipts, [{id:id(1), status:"saved"}]);
  assert.deepEqual(readCalendarList(values, store, false, null, command), saved);
  const again = readCalendarList(values, store, false, null, add(2, "https://" + path));
  assert.deepEqual(again.calendars, saved.calendars);
  assert.equal(again.web!.revision, saved.web!.revision);
  assert.deepEqual(again.web!.receipts.at(-1), {id:id(2), status:"saved", duplicate:true});
  assert.deepEqual(readCalendarList(values, store, true).calendars, saved.calendars);
  const sources = configFrom(null, saved.calendars).sources;
  const entries = calendarDirectory(sources, []);
  const report = editorDirectory(entries, sources, again.web!);
  assert.deepEqual(JSON.parse(report).calendars[0].fields, {...fields,name:"Family"});
  assert.equal(JSON.parse(report).addRevision, "initial");
  assert.doesNotMatch(report + directoryText(entries), /private-token|example\.test|https:|webcal:/);
});

test("independent web additions can share a revision but an old request cannot undo a later removal", () => {
  const store = calendarStore();
  const send = (edit: ReturnType<typeof add> | {id:string;command:unknown}) => readCalendarList({}, store, false, null, edit);
  const first = add(1, "demo/apple");
  send(first);
  const both = send(add(2, "webcals://demo/proton"));
  assert.deepEqual(both.calendars.map(c => c.url), ["https://demo/apple","https://demo/proton"]);
  const beforeRemoval = both.web!.revision;
  const removed = send({id:id(3), command:{version:1,action:"remove",index:0,expected:beforeRemoval}});
  assert.equal(removed.web!.lastRemoval, removed.web!.revision);
  for (let n = 4; n < 38; n++) send(add(n, "https://demo/proton"));
  const replay = send(first);
  assert.deepEqual(replay.calendars, removed.calendars);
  assert.equal(replay.web!.receipts.at(-1)!.status, "changed");
  const readded = send(add(38, "demo/apple", replay.web!.lastRemoval));
  assert.deepEqual(readded.calendars.map(c => c.url), ["https://demo/proton","https://demo/apple"]);

  const nativeRemoval = readCalendarList({manage_calendars:{action:"remove",url:"demo/apple"}}, store, true);
  assert.notEqual(nativeRemoval.web!.lastRemoval, readded.web!.lastRemoval);
  assert.equal(send(add(39, "demo/apple", readded.web!.lastRemoval)).web!.receipts.at(-1)!.status, "changed");
});

test("reject malformed subscriptions and options without exposing a link or acknowledging a failed write", () => {
  const store = calendarStore();
  readCalendarList({}, store, true);
  for (const [n, link] of ["", "  ", "ftp://example.test/a", "https:/", "https://", "http:///path", "/relative", "mailto:person@example.test", "two words", "https://[broken"].entries()) {
    const invalid = readCalendarList({}, store, false, null, add(n,link));
    assert.equal(invalid.web!.receipts.at(-1)!.status, "invalid");
    assert.deepEqual(invalid.calendars, []);
  }
  const invalidFields = readCalendarList({}, store, false, null, add(10,"demo","initial",{...addFields, lead:"99"}));
  assert.equal(invalidFields.web!.receipts.at(-1)!.status, "invalid");
  const failing = {...store, setItem: (k: string, v: string) => {store.setItem(k,v); throw Error("Full");}};
  const request = add(11, "example.test:8080/calendar");
  assert.equal(readCalendarList({}, failing, false, null, request).ok, false);
  assert.deepEqual(readCalendarList({}, store, true).web, invalidFields.web);
  const retry = readCalendarList({}, store, false, null, request);
  assert.deepEqual(retry.calendars, [{url:"https://example.test:8080/calendar",name:"",alerts:true}]);
  assert.equal(retry.web!.receipts.at(-1)!.status, "saved");
});

test("select either identically named feed, preserve its link and settings, reject stale positions, and retry exactly once", () => {
  const store = calendarStore();
  const first = "https://example.test/first-secret", second = "https://example.test/second-secret";
  readCalendarList(native(first), store, true);
  const start = readCalendarList(native(second), store, true);
  const fields = {...editorFields(start.calendars[1]), name:"New name", alerts:false, emoji:"star",
    private_front:true, lead:"10", reminder_sound:"silent", url:"https://ignored.test"};
  const command = {version:1, action:"save", index:1, expected:start.web!.revision, fields};
  const saved = readCalendarList(null, store, false, null, {id:id(1), command});
  assert.deepEqual(saved.calendars[0], start.calendars[0]);
  assert.deepEqual(saved.calendars[1], {url:second, name:"New name", alerts:false, emoji:"star", privateFront:true, lead:10, visualOnly:true});
  assert.equal(saved.web!.receipts[0].status,"saved");
  assert.deepEqual(readCalendarList(native(second), store, true).calendars, saved.calendars);
  assert.deepEqual(readCalendarList(null, store, false, null, {id:id(1), command}).web, saved.web);

  const stale = readCalendarList(null, store, false, null, {id:id(2), command:{...command, action:"remove"}});
  assert.deepEqual(stale.calendars,saved.calendars);
  assert.equal(stale.web!.receipts.at(-1)!.status,"changed");
  const remove = {id:id(3), command:{version:1, expected:saved.web!.revision, index:0, action:"remove"}};
  const removed = readCalendarList(null, store, false, null, remove);
  assert.deepEqual(removed.calendars,[saved.calendars[1]]);
  assert.equal(removed.web!.receipts.at(-1)!.status,"removed");
  assert.deepEqual(readCalendarList(null, store, false, null, remove),removed);
  assert.deepEqual(readCalendarList(null, store, false, null, {...remove,id:id(4)}).calendars,removed.calendars);
});

test("the previous Add does not replay a web removal on restart, and the same URL can be deliberately added again", () => {
  const store = calendarStore(), values = native("https://example.test/last-secret");
  const last = readCalendarList(values, store, true);
  const edit = {id:id(5), command:{version:1, action:"remove", index:0, expected:last.web!.revision}};
  const failing = {...store, setItem: (k: string, v: string) => {store.setItem(k,v); throw Error("No space");}};
  assert.equal(readCalendarList(null, failing, false, null, edit).ok, false);
  assert.deepEqual(readCalendarList(values, store, true).web, last.web);
  assert.equal(readCalendarList(values, store, false, null, edit).calendars.length,0);
  assert.equal(readCalendarList(values, store, true).calendars.length,0);
  readCalendarList({manage_calendars:{action:"list"}}, store, true);
  assert.deepEqual(readCalendarList(values, store, true).calendars,last.calendars);
  const again = readCalendarList(values, store, true);
  const browse = {manage_calendars:{...values.manage_calendars,action:"list"}};
  const removeWhileBrowsing = {id:id(7),command:{...edit.command,expected:again.web!.revision}};
  assert.equal(readCalendarList(browse, store, false, null, removeWhileBrowsing).calendars.length,0);
  assert.equal(readCalendarList(browse, store, true).calendars.length,0);
  assert.deepEqual(readCalendarList(values, store, true).calendars,last.calendars);
});

test("the editor exports only display labels and preferences, and invalid settings cannot overwrite a feed", () => {
  const store = calendarStore(), values = native("https://example.test/subscription-secret");
  const list = readCalendarList(values, store, true);
  const sources = configFrom(null,list.calendars).sources;
  const directory = editorDirectory(calendarDirectory(sources,[]),sources,list.web!);
  assert.doesNotMatch(directory,/https?:|subscription-secret|lastEdit/);
  assert.deepEqual(JSON.parse(directory).calendars[0].fields,editorFields(list.calendars[0]));
  const bad = readCalendarList(null, store, false, null, {id:id(6),command:{version:1, action:"save",index:0,
    expected:list.web!.revision,fields:{...editorFields(list.calendars[0]),emoji:"bad"}}});
  assert.deepEqual(bad.calendars,list.calendars);
  assert.equal(bad.web!.receipts.at(-1)!.status,"invalid");
  const added = readCalendarList(native("https://example.test/other"),store,true);
  assert.notEqual(added.web?.revision,list.web?.revision);
});
