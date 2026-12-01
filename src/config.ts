/**
 * Combine the list of calendars with the bar's general settings.
 */

export type SettingsValues = Record<string, unknown>;

import { numberedCalendars } from "./calendar-list.ts";
import { defaultName, vendorOf, type Source } from "./sources.ts";
import type { WorkingHours } from "./availability.ts";

export interface Config {
  sources: Source[];
  /** Warn this many minutes before; 0: no early warning. */
  lead: number;
  atStart: boolean;
  sound: boolean;
  allDay: boolean;
  refreshMinutes: number;
  hours: WorkingHours;
}

function group(values: SettingsValues | null, key: string): SettingsValues {
  const g = values !== null ? values[key] : null;
  return g !== null && typeof g === "object" ? (g as SettingsValues) : {};
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

function minutes(value: unknown, fallback: number): number {
  const match = typeof value === "string" && /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(value);
  return match ? +match[1] * 60 + +match[2] : fallback;
}

export function configFrom(values: SettingsValues | null, calendars = numberedCalendars(values)): Config {
  const sources = calendars.map((entry, index) => {
    const vendor = vendorOf(entry.url);
    return { ...entry, index, vendor, name: entry.name || defaultName(vendor), usePublishedName: !entry.name };
  });
  // The settings for all calendars sit in their own group, under a heading of their own in the web page.
  const general = group(values, "general");
  const lead = +str(general.alert_minutes, "5");
  const refresh = +str(general.refresh_minutes, "10");
  const work = group(values, "availability");
  return {
    sources,
    lead: lead >= 0 ? lead : 5,
    atStart: bool(general.alert_at_start, true),
    sound: bool(general.sound, true),
    allDay: bool(general.all_day, true),
    refreshMinutes: refresh >= 1 ? refresh : 10,
    hours: {
      days: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((key, i) => bool(work[key], i >= 1 && i <= 5)),
      start: minutes(work.start, 9 * 60), end: minutes(work.end, 17 * 60),
      minimum: work.minimum === "60" ? 60 : 30,
    },
  };
}
