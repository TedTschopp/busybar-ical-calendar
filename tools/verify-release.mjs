// Check a locally built or previously published pair without executing the installer.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { appId, panelFile, sha256 } from "./usb-install.mjs";

const [version, archivePath, installerPath] = process.argv.slice(2);
const archive = readFileSync(archivePath);
const member = name => execFileSync("tar", ["-xOzf", archivePath, appId + "/" + name]);
const manifest = JSON.parse(member("appmeta/manifest.json"));
if (manifest.id !== appId || manifest.version !== version) {
  throw new Error("The archived app ID or version does not match the release.");
}

const installer = readFileSync(installerPath, "utf8");
// build.mjs passes this JSON object to the standalone installer's entry point.
const argument = installer.match(/^try \{ await runUsbInstaller\((\{[^\n]+\}), process\.argv\.slice\(2\)\); \}$/m);
if (!argument) throw new Error("The USB installer is missing its release payload.");
const payload = JSON.parse(argument[1]);
if (payload.version !== version || payload.archiveHash !== sha256(archive) ||
    payload.panelHash !== sha256(member(panelFile)) || !Buffer.from(payload.archive, "base64").equals(archive)) {
  throw new Error("The USB installer and the app archive do not contain the same release.");
}
console.log("Verified iCal Calendar " + version + ", its Saved calendars manager and the matching USB installer.");
