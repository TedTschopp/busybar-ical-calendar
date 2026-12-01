/**
 * The calendars set up in the bar's web page, and what kind of service each is.
 * The service only switches on known quirks (Microsoft's cut-off bodies); the
 * parsing is the same for all.
 */

import type { Emoji } from "./emoji.ts";

export type Vendor = "microsoft" | "google" | "apple" | "proton" | "fastmail" | "other";

export interface Calendar {
  url: string;
  name: string;
  alerts: boolean;
  emoji?: Emoji;
  privateFront?: boolean;
  /** Absent means inherit the app's reminder lead time. */
  lead?: number;
  visualOnly?: boolean;
}

export interface Source extends Calendar {
  /** Position in the current calendar list. Cached events are reindexed by feed URL when it changes. */
  index: number;
  vendor: Vendor;
  /** The saved-list view can use the feed's own title until the user gives it a name. */
  usePublishedName?: boolean;
}

/** webcal:// is https:// for anything that is not a calendar app; spaces around a pasted link go. */
export function normalizeUrl(raw: string): string {
  const url = raw.trim();
  if (/^webcals?:\/\//i.test(url)) return "https://" + url.replace(/^webcals?:\/\//i, "");
  if (!/^https?:\/\//i.test(url) && url !== "") return "https://" + url;
  return url;
}

/** Shared with the web panel. Validate the host without rewriting a signed path or query. */
export function validSubscriptionLink(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const raw = value.trim();
  if (!raw || /[\s\\\x00-\x1f\x7f]/.test(raw)) return false;
  const scheme = /^([a-z][a-z\d+.-]*):\/\//i.exec(raw);
  if (scheme && !/^(https?|webcals?)$/i.test(scheme[1])) return false;
  // A bare host can include a numeric port or be the built-in "demo" feed.
  if (!scheme && /^[a-z][a-z\d+.-]*:(?!\d+(?:[/?#]|$))/i.test(raw)) return false;
  const address = scheme ? raw.slice(scheme[0].length) : raw;
  if (!address || /^[/?#]/.test(address)) return false;
  try { return !!new URL("https://" + address).hostname; }
  catch { return false; }
}

export function vendorOf(url: string): Vendor {
  const host = (/^https?:\/\/([^/?#]+)/i.exec(url) || ["", ""])[1].toLowerCase();
  // The demo calendar (src/demo.ts): "demo/<service>" takes that service's look.
  if (host === "demo") {
    const v = (/^https?:\/\/demo\/([a-z]+)/i.exec(url) || ["", ""])[1].toLowerCase();
    return v === "microsoft" || v === "google" || v === "apple" || v === "proton" || v === "fastmail" ? v : "other";
  }
  if (host.endsWith("outlook.office365.com") || host.endsWith("outlook.live.com") || host.endsWith("outlook.office.com")) return "microsoft";
  if (host === "calendar.google.com" || host.endsWith(".google.com")) return "google";
  if (host.endsWith("icloud.com")) return "apple";
  if (host.endsWith("proton.me")) return "proton";
  if (host === "user.fm" || host.endsWith("fastmail.com")) return "fastmail";
  return "other";
}

const NAMES: Record<Vendor, string> = {
  microsoft: "Outlook",
  google: "Google",
  apple: "iCloud",
  proton: "Proton",
  fastmail: "Fastmail",
  other: "Calendar",
};

export function defaultName(vendor: Vendor): string {
  return NAMES[vendor];
}
