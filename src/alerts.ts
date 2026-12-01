/**
 * Which meeting the app warns about, and which it only shows.
 *
 * A warning is for a meeting with a time (not a whole day), not marked free,
 * from a calendar whose warnings are on. It comes `lead` minutes before the
 * start ("soon") and stays until dismissed. Its point is to pull a person out of
 * focus, where notifications on the screen go unseen, so it is loud once and not
 * twice: at the start a second warning ("now") comes only if the first one is
 * still up (nobody saw it), or if there was no early warning. A dismissed
 * warning is remembered by meeting and moment, so it does not come back after a
 * restart.
 */

import type { Instance } from "./agenda.ts";
import { hash } from "./ics/parse.ts";
import type { Source } from "./sources.ts";

const MIN = 60000;
/** How long the "now" warning can stay up at most, if not dismissed. */
const NOW_WINDOW = 5 * MIN;

export type AlertKind = "soon" | "now";

export interface Alert {
  kind: AlertKind;
  instance: Instance;
  key: string;
  audible: boolean;
}

export interface AlertSettings {
  /** Minutes before the start; 0 turns the early warning off. */
  lead: number;
  atStart: boolean;
  sound?: boolean;
  /** Whether each calendar warns, by its index. */
  sources: readonly (boolean | Pick<Source, "alerts" | "lead" | "visualOnly">)[];
}

export function alertKey(kind: AlertKind, x: Instance): string {
  return `${kind}|${x.uid || signature(x)}|${x.start}`;
}

const signature = (x: Instance) => "event-" + hash(x.title + "|" + x.end);

/** Remember both ways feeds identify duplicates, even if the other copy arrives after dismissal. */
export function receiptKeys(kind: AlertKind, x: Instance): string[] {
  const keys: string[] = [];
  for (const copy of x.copies || [x]) {
    for (const key of [alertKey(kind, copy), `${kind}|${signature(copy)}|${copy.start}`]) {
      if (!keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

export function acknowledged(kind: AlertKind, x: Instance, receipts: readonly string[]): boolean {
  if (!x.uid && receipts.includes(`${kind}||${x.start}`)) return true;
  return receipts.length > 0 && (receipts.includes(alertKey(kind, x)) || receiptKeys(kind, x).some((key) => receipts.includes(key)));
}

/** A negative lead means no contributing calendar wants this type of warning. */
function reminder(x: Instance, settings: AlertSettings) {
  let lead = -1;
  let audibleLead = -1;
  for (const copy of x.copies || [x]) {
    const rule = settings.sources[copy.source];
    if (copy.allDay || copy.free || !rule || (typeof rule === "object" && !rule.alerts)) continue;
    const minutes = typeof rule === "object" ? rule.lead ?? settings.lead : settings.lead;
    lead = Math.max(lead, minutes);
    if (settings.sound !== false && (typeof rule !== "object" || !rule.visualOnly)) audibleLead = Math.max(audibleLead, minutes);
  }
  return { lead, audibleLead };
}

export function alertable(x: Instance, s: AlertSettings): boolean {
  return reminder(x, s).lead >= 0;
}

/** A newly due warning can take the screen while an older visual reminder is waiting for dismissal. */
export function currentAlert(agenda: readonly Instance[], now: number, s: AlertSettings, dismissed: readonly string[]): Alert | null {
  let selected: Alert | null = null;
  let latest = -Infinity;
  let bestPriority = -1;
  for (let i = 0; i < agenda.length; i += 1) {
    const x = agenda[i];
    if (x.start - now > Math.max(15, s.lead) * MIN) break;
    if (Math.max(x.end, x.start + MIN) <= now) continue;
    const { lead, audibleLead } = reminder(x, s);
    if (lead < 0) continue;
    const kind = now >= x.start ? "now" : "soon";
    let due = x.start;
    let audible = audibleLead >= 0;
    if (kind === "soon") {
      if (lead === 0 || now < x.start - lead * MIN) continue;
      audible = audibleLead > 0 && now >= x.start - audibleLead * MIN;
      due = x.start - (audible ? audibleLead : lead) * MIN;
    } else if (!s.atStart || now >= x.start + NOW_WINDOW || acknowledged("soon", x, dismissed)) continue;
    const priority = (audible ? 2 : 0) + (kind === "now" ? 1 : 0);
    if (due < latest || (due === latest && priority <= bestPriority) || acknowledged(kind, x, dismissed)) continue;
    selected = { kind, instance: x, key: alertKey(kind, x), audible };
    latest = due;
    bestPriority = priority;
  }
  return selected;
}

/** When the next warning starts after `now`, or Infinity. The scheduler keeps the network quiet before it. */
export function nextAlertAt(agenda: readonly Instance[], now: number, s: AlertSettings): number {
  let best = Infinity;
  for (let i = 0; i < agenda.length; i += 1) {
    const x = agenda[i];
    if (x.start <= now) continue;
    const { lead, audibleLead } = reminder(x, s);
    if (lead < 0) continue;
    const soon = x.start - lead * MIN;
    if (lead > 0 && soon > now && soon < best) best = soon;
    const chime = x.start - audibleLead * MIN;
    if (audibleLead > 0 && chime > now && chime < best) best = chime;
    if (s.atStart && x.start > now && x.start < best) best = x.start;
  }
  return best;
}
