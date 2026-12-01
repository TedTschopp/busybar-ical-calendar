import { device } from "@shared/device";
import { directoryText, editorDirectory, type CalendarLabel } from "./calendar-directory.ts";
import type { LegacyImport } from "./calendar-list.ts";
import type { EditState, WebEdit } from "./calendar-edits.ts";
import type { Source } from "./sources.ts";

const DIRECTORY = "/ext/data/saved-calendars.txt";
const EDITOR = "/ext/data/saved-calendars.json";
const IMPORT = "numbered-calendars.json";

let desired = {text: "", editor: ""};
const written = {text: "", editor: ""};
let writing: Promise<void> | undefined;

// A second edit can arrive while the device is writing the first list.
export function writeDirectory(entries: readonly CalendarLabel[], sources: readonly Source[], web?: EditState): Promise<void> {
  desired = {text: directoryText(entries), editor: web ? editorDirectory(entries, sources, web) : ""};
  if (!writing) writing = flushDirectory();
  return writing;
}

async function flushDirectory(): Promise<void> {
  // Yield once so the caller has assigned the shared promise even for a no-op.
  await Promise.resolve();
  try {
    let next;
    do {
      next = desired;
      if (next.editor && next.editor !== written.editor) {
        await device.writeTextFile(EDITOR, next.editor);
        written.editor = next.editor;
      }
      if (next.text !== written.text) {
        await device.writeTextFile(DIRECTORY, next.text);
        written.text = next.text;
      }
    } while (desired !== next);
  } finally { writing = undefined; }
}

/** A unique filename keeps two browser tabs from overwriting each other's requests. */
export async function processWebEdits(apply: (edit: WebEdit) => Promise<boolean>): Promise<void> {
  const {list} = await device.get<{list: {name: string}[]}>("storage/list?path=/ext/data");
  for (const file of list) {
    const match = /^web-edit-([a-f0-9]{32})\.json$/.exec(file.name);
    if (!match) continue;
    const path = "/ext/data/" + file.name;
    let command: unknown;
    try { command = await device.get<unknown>("storage/read?path=" + path); }
    catch { continue; } // A file being uploaded can be incomplete until the next check.
    if (await apply({id: match[1], command})) await device.removeFile(path);
  }
}

/** The USB installer stages old slots here before the new firmware form hides them. */
export async function readLegacyFile(): Promise<LegacyImport | null> {
  const contents = await device.get<{ list: {name: string}[] }>("storage/list?path=/ext/data");
  if (!contents.list.some((file) => file.name === IMPORT)) return null;
  const file = await device.get<{ version: number; id: string; values: Record<string, {url?: unknown}> }>("storage/read?path=/ext/data/" + IMPORT);
  if (file.version !== 1 || typeof file.id !== "string" || !file.id || !file.values || !Object.keys(file.values).length ||
      !Object.keys(file.values).every((key) => /^calendar_[1-9]\d*$/.test(key) && typeof file.values[key]?.url === "string")) {
    throw new Error("Could not read the old calendar fields");
  }
  return file;
}

export function removeLegacyFile(): Promise<void> {
  return device.removeFile("/ext/data/" + IMPORT);
}
