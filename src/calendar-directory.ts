import { defaultName, type Source, type Vendor } from "./sources.ts";
import type { Emoji } from "./emoji.ts";
import type { SourceState } from "./store.ts";
import { editorFields, type EditState } from "./calendar-edits.ts";

/** Only these fields are sent to the rear display and the names-only download. */
export interface CalendarLabel {
  name: string;
  vendor: Vendor;
  emoji?: Emoji;
}

export function calendarDirectory(sources: readonly Source[], states: readonly SourceState[]): CalendarLabel[] {
  return sources.map((source, i) => {
    const title = (source.usePublishedName && states[i]?.calendarName) || source.name;
    const name = /(?:https?|webcals?):\/\//i.test(title) ? defaultName(source.vendor) : title.replace(/\s+/g, " ").trim();
    return { name: name || defaultName(source.vendor), vendor: source.vendor, emoji: source.emoji };
  });
}

const symbols: Record<Emoji, string> = {
  briefcase: "💼", house: "🏠", heart: "❤️", cap: "🎓", plane: "✈️", music: "🎵",
  soccer: "⚽", star: "⭐", cake: "🎂", car: "🚗", tree: "🌳", paw: "🐾",
};

function label(entry: CalendarLabel): string {
  const provider = defaultName(entry.vendor);
  const detail = entry.name !== provider ? ` (${provider})` : "";
  return `${entry.emoji ? symbols[entry.emoji] + " " : ""}${entry.name}${detail}`;
}

export function directoryText(entries: readonly CalendarLabel[]): string {
  return [`${entries.length} saved calendar${entries.length === 1 ? "" : "s"}`,
    ...entries.map((entry, i) => `${i + 1}. ${label(entry)}`)].join("\n") + "\n";
}

export function editorDirectory(entries: readonly CalendarLabel[], sources: readonly Source[], web: EditState): string {
  const calendars = entries.map((entry, i) => {
    const fields = editorFields(sources[i]);
    fields.name = sources[i].usePublishedName || /(?:https?|webcals?):\/\//i.test(fields.name) ? "" : fields.name;
    return {label: label(entry), fields};
  });
  const receipts = web.receipts.map(({id, status, duplicate}) => ({id, status, duplicate}));
  return JSON.stringify({version: 1, revision: web.revision, addRevision: web.lastRemoval || "initial", receipts, calendars});
}
