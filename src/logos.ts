/**
 * Pixel marks of the calendar services, 8x8, so a meeting shows where it comes
 * from at a glance. Michael's decision of 20.11.2026: the app draws the services'
 * marks on the bar (the rule against service logos is about the announcement's
 * key visual, not the app).
 *
 * Each mark is a picture in rows of characters with its own palette; a space is
 * transparent. The back screen is grey: the firmware turns the colours to grey
 * there, which keeps the shapes.
 */

import type { Instance } from "./agenda.ts";
import { EMOJI, LOCK, isEmoji, type Emoji } from "./emoji.ts";
import type { Source, Vendor } from "./sources.ts";

export type CalendarStyle = Vendor | Pick<Source, "vendor" | "emoji" | "privateFront">;
export type Icon = Emoji | "lock";

/** Both a shared meeting and its owner-only details pass through this display boundary. */
export function calendarView(x: Instance, calendars: readonly CalendarStyle[], display: "front" | "back", privateThrough = Infinity) {
  const hidden = (copy: Instance) => {
    const source = calendars[copy.source];
    return typeof source === "object" && source.privateFront === true;
  };
  const privateCopy = x.copies ? x.copies.find(hidden) : hidden(x) ? x : undefined;
  if (display === "front" && (x.start >= privateThrough || privateCopy)) {
    return { vendor: "other" as const, icon: "lock" as const, title: x.free ? "Free" : "Busy" };
  }
  const entry = privateCopy || x;
  const style = calendars[entry.source];
  return { vendor: typeof style === "string" ? style : style?.vendor || "other",
    icon: typeof style === "object" && isEmoji(style.emoji) ? style.emoji : undefined, title: entry.title };
}

export const iconGlyph = (icon: Icon) => icon === "lock" ? LOCK : EMOJI[icon];

interface Mark {
  rows: readonly string[];
  colors: Readonly<Record<string, string>>;
}

const MARKS: Record<Exclude<Vendor, "apple">, Mark> = {
  // Outlook: the blue tile with a white "O", the envelope behind it.
  microsoft: {
    rows: [
      "  llllll",
      "ddddddll",
      "ddwwddll",
      "dwddwdll",
      "dwddwdll",
      "ddwwddll",
      "ddddddll",
      "  llllll",
    ],
    colors: { d: "#0A4FA3", w: "#FFFFFF", l: "#28A8EA" },
  },
  // Google Calendar: a white page framed in blue, yellow and green, the folded red corner, the blue date in it.
  google: {
    rows: [
      " bbbbbb ",
      "bwwwwwwy",
      "bwbbbbwy",
      "bwwwbwwy",
      "bwwbwwwy",
      "bwbbbbwy",
      "bwwwwwrr",
      " gggggr ",
    ],
    colors: { b: "#4285F4", w: "#FFFFFF", y: "#FBBC04", g: "#34A853", r: "#EA4335" },
  },
  // Proton Calendar: the purple tile with a light calendar grid.
  proton: {
    rows: [
      " pppppp ",
      "pPPPPPPp",
      "pPwwwwPp",
      "pPwlwlPp",
      "pPwwwwPp",
      "pPwlwlPp",
      "pPPPPPPp",
      " pppppp ",
    ],
    colors: { p: "#6D4AFF", P: "#8A6CFF", w: "#FFFFFF", l: "#C4B5FF" },
  },
  // Fastmail: the dark blue tile with a white envelope.
  fastmail: {
    rows: [
      " nnnnnn ",
      "nnnnnnnn",
      "nwwwwwwn",
      "nwnwwnwn",
      "nwwnnwwn",
      "nwwwwwwn",
      "nnnnnnnn",
      " nnnnnn ",
    ],
    colors: { n: "#0067B9", w: "#FFFFFF" },
  },
  // Anything else: a plain calendar page.
  other: {
    rows: [
      " g gg g ",
      "gggggggg",
      "wwwwwwww",
      "wkwkwkww",
      "wwwwwwww",
      "wkwkwkww",
      "wwwwwwww",
      " wwwwww ",
    ],
    colors: { g: "#8A8F98", w: "#E8EAED", k: "#5F6368" },
  },
};

// Five rows of ink fit between the iCloud icon's red binding and the bottom of the page.
const DATE_DIGITS = [
  ["###", "#.#", "#.#", "#.#", "###"], // 0
  ["...", ".#.", ".#.", ".#.", ".#."], // 1
  ["##.", "..#", ".#.", "#..", "###"], // 2
  ["##.", "..#", ".##", "..#", "##."], // 3
  ["#.#", "#.#", "###", "..#", "..#"], // 4
  ["###", "#..", "##.", "..#", "##."], // 5
  [".##", "#..", "###", "#.#", "###"], // 6
  ["...", "###", "..#", ".#.", ".#."], // 7
  ["###", "#.#", "###", "#.#", "###"], // 8
  ["###", "#.#", "###", "..#", "##."], // 9
];

// Narrow tens leave a white pixel between the digits and a white margin on either side.
const DATE_TENS = [
  null,
  ["..", "#.", "#.", "#.", "#."],
  ["##", ".#", "##", "#.", "##"],
  ["##", ".#", "##", ".#", "##"],
];

let lastAppleMark: { day: number; mark: Mark } | undefined;

function markFor(vendor: Vendor, dayOfMonth?: number): Mark {
  if (vendor !== "apple") return MARKS[vendor];
  const day = dayOfMonth ?? new Date().getDate();
  if (lastAppleMark?.day === day) return lastAppleMark.mark;
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new RangeError("Calendar day must be 1 through 31");

  const units = DATE_DIGITS[day % 10];
  const tens = DATE_TENS[Math.floor(day / 10)];
  const rows = [" rrrrrr ", "rrrrrrrr"];
  for (let y = 0; y < units.length; y += 1) {
    const digits = tens === null ? `..${units[y]}...` : `.${tens[y]}.${units[y]}.`;
    rows.push(digits.replace(/\./g, "w").replace(/#/g, "k"));
  }
  rows.push(" wwwwww ");
  const mark = { rows, colors: { r: "#FF3B30", w: "#FFFFFF", k: "#1C1C1E" } };
  lastAppleMark = { day, mark };
  return mark;
}

/** The mark as XPM2 text for an `xpmbitmap` element. */
export function logoXpm(vendor: Vendor, dayOfMonth?: number, icon?: Icon): string {
  const mark: Mark = icon ? iconGlyph(icon) : markFor(vendor, dayOfMonth);
  const keys = Object.keys(mark.colors);
  const palette = ["  c none"];
  for (let i = 0; i < keys.length; i += 1) palette.push(`${keys[i]} c ${mark.colors[keys[i]]}`);
  return ["! XPM2", `8 8 ${palette.length} 1`, ...palette, ...mark.rows].join("\n");
}

export const LOGO_SIZE = 8;

/** For the tests and the preview: the colour of one pixel, or null where it is transparent. */
export function logoPixel(vendor: Vendor, x: number, y: number, dayOfMonth?: number): string | null {
  const mark = markFor(vendor, dayOfMonth);
  const c = mark.rows[y].charAt(x);
  return c === " " ? null : mark.colors[c];
}
