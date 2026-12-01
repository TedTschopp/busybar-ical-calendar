import { readFile } from "node:fs/promises";
import settings from "../src/appmeta/settings.json" with { type: "json" };
import { validSubscriptionLink } from "../src/sources.ts";
import { begin, end } from "./usb-install.mjs";

export async function panelPayload() {
  const [source, styles] = await Promise.all(["js", "css"].map(ext =>
    readFile(new URL("../web/saved-calendars." + ext, import.meta.url), "utf8")));
  const editable = {};
  for (const name of ["name", "emoji", "private_front", "alerts", "lead", "reminder_sound"]) {
    const {type, label, description, default: initial, max_length, options} = settings.fields.manage_calendars.fields[name];
    editable[name] = {type, label, description, default: initial, max_length, options};
  }
  const script = "(" + source + ")(" + JSON.stringify(editable).replaceAll("<", "\\u003c") + ", " + validSubscriptionLink.toString() + ");\n";
  if (/<\/script/i.test(script) || /<\/style/i.test(styles)) throw new Error("Invalid calendar panel assets.");
  const block = begin + "\n<style>\n" + styles + "</style>\n<script>\n" + script + "</script>\n" + end;
  return block;
}
