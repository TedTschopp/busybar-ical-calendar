import { pathToFileURL } from "node:url";
import { takeDevice } from "@busy-app/cli/dist/lib/device.js";
import { panelPayload } from "./panel-payload.mjs";
import { writePanel } from "./usb-install.mjs";

export async function updatePanel(device, remove) {
  return writePanel(device, remove ? null : await panelPayload());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { device, rest } = takeDevice(process.argv.slice(2));
    if (rest.length !== 1 || !["install", "remove"].includes(rest[0])) {
      throw new Error("Use web:install or web:remove with optional --addr and --password.");
    }
    await updatePanel(device, rest[0] === "remove");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
