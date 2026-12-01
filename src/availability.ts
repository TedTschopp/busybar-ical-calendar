import type { Instance } from "./agenda.ts";
import type { ZoneResolver } from "./ics/tz.ts";
import type { SourceState } from "./store.ts";

const MIN = 60000;
const DAY = 1440 * MIN;

export interface WorkingHours {
  days: boolean[]; // Sunday first
  start: number;
  end: number;
  minimum: number;
}

export type Availability =
  | { kind: "unknown" | "none" | "settings" }
  | { kind: "block"; start: number; end: number; startOffset: number; endOffset: number;
      boundary: "meeting" | "workday" | "coverage" | "horizon"; meeting: Instance | null };

/** All feeds must cover a gap. Older caches lack coverage information and get a fresh read. */
export function commonCoverage(sources: readonly SourceState[], now: number, refreshMinutes: number): number {
  if (!sources.length) return 0;
  let end = Infinity;
  for (const source of sources) {
    if (source.error || !source.updated || now - source.updated > 2 * refreshMinutes * MIN) return 0;
    end = Math.min(end, source.coveredThrough || 0);
  }
  return end;
}

/** Walk the sorted agenda, extending the busy interval through overlaps and touching meetings. */
export function nextFreeBlock(agenda: readonly Instance[], now: number, hours: WorkingHours,
  zone: ZoneResolver, coverage: number): Availability {
  if (hours.start === hours.end || !hours.days.some(Boolean)) return { kind: "settings" };
  const wall = now + zone.localOffset(now) * MIN;
  const midnight = Math.floor(wall / DAY) * DAY;
  const horizon = zone.daysAfter(now, 7);
  const overnight = hours.end < hours.start;
  const minimum = hours.minimum * MIN;
  const block = (start: number, end: number, boundary: "meeting" | "workday" | "coverage" | "horizon", meeting: Instance | null): Availability =>
    ({ kind: "block", start, end, startOffset: zone.localOffset(start), endOffset: zone.localOffset(end), boundary, meeting });

  for (let day = overnight ? -1 : 0; day <= 7; day++) {
    const date = midnight + day * DAY;
    if (!hours.days[new Date(date).getUTCDay()]) continue;
    const closing = zone.localInstant(date + hours.end * MIN + (overnight ? DAY : 0));
    const windowEnd = Math.min(closing, horizon);
    let cursor = Math.max(now, zone.localInstant(date + hours.start * MIN));
    if (windowEnd - cursor < minimum) continue;
    const verifiedEnd = Math.min(windowEnd, coverage);
    if (verifiedEnd <= cursor) return { kind: "unknown" };
    for (const event of agenda) {
      if (event.start >= verifiedEnd) break;
      if (event.free || event.end <= cursor || event.end <= event.start) continue;
      if (event.start - cursor >= minimum) return block(cursor, event.start, "meeting", event);
      cursor = Math.max(cursor, event.end);
      if (cursor >= windowEnd) break;
    }
    if (verifiedEnd - cursor >= minimum) {
      const boundary = verifiedEnd < windowEnd ? "coverage" : windowEnd < closing ? "horizon" : "workday";
      return block(cursor, verifiedEnd, boundary, null);
    }
    if (verifiedEnd < windowEnd && windowEnd - cursor >= minimum) return { kind: "unknown" };
  }
  return { kind: "none" };
}
