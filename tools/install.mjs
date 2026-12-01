import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { takeDevice } from "@busy-app/cli/dist/lib/device.js";
import { appId, installCalendar, panelFile, prepareUpgrade, sha256 } from "./usb-install.mjs";

try {
  const {device, rest} = takeDevice(process.argv.slice(2));
  if (rest.includes("--help") || rest.includes("-h")) {
    console.log("npm run app:install -- [file.tgz] [--addr HOST] [--password VALUE]\nUse --prepare-only to stage old numbered feeds before a manual app upgrade.");
  } else if (rest.length === 1 && rest[0] === "--prepare-only") {
    await prepareUpgrade(device);
  } else {
    if (rest.length > 1 || rest.some(arg => arg.startsWith("-"))) throw new Error("Use app:install --help for supported options.");
    const path = resolve(rest[0] || "dist/" + appId + ".tgz");
    const archive = await readFile(path);
    const member = name => execFileSync("tar", ["-xOzf", "-", appId + "/" + name], {input: archive});
    const manifest = JSON.parse(member("appmeta/manifest.json"));
    if (manifest.id !== appId) throw new Error("Select an iCal Calendar package.");
    const [major, minor] = manifest.version.split(".").map(Number);
    const panelHash = major > 0 || minor >= 7 ? sha256(member(panelFile)) : null;
    await installCalendar(device, archive, {version: manifest.version, archiveHash: sha256(archive), panelHash});
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
