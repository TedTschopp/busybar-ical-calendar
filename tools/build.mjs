import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { build } from "@busy-app/cli/dist/lib/build.js";
import { buildCommand } from "@busy-app/cli/dist/commands/build.js";
import { requireProject } from "@busy-app/cli/dist/lib/paths.js";
import manifest from "../src/appmeta/manifest.json" with {type: "json"};
import { panelPayload } from "./panel-payload.mjs";
import { appId, panelFile, sha256 } from "./usb-install.mjs";

async function main() {
  const {values} = parseArgs({options: {
    out: {type: "string", default: "dist"}, emit: {type: "string", default: "tgz"},
    "tgz-name": {type: "string", default: "{id}.tgz"}, addr: {type: "string"},
    bundle: {type: "boolean"}, "no-minify": {type: "boolean"}, help: {type: "boolean", short: "h"},
  }});
  if (values.help) return buildCommand(["--help"]);
  if (!["tgz","dir","both"].includes(values.emit)) throw new Error("--emit must be tgz, dir or both.");
  if (manifest.id !== appId) throw new Error("The manifest does not match the calendar installer.");
  const name = values["tgz-name"].replaceAll("{id}", appId).replaceAll("{version}", manifest.version);
  if (basename(name) !== name || !name.endsWith(".tgz") || /[{}\\]/.test(name)) throw new Error("Use a .tgz filename with optional {id} and {version} placeholders.");
  const out = resolve(values.out);
  await mkdir(out, {recursive:true});
  const staging = await mkdtemp(join(out,".ical-build-"));
  try {
    const appDir = await build(requireProject(process.cwd()), {out:staging, emit:"dir", addr:values.addr, bundle:values.bundle, minify:!values["no-minify"]});
    const panel = await panelPayload();
    const resource = join(appDir, panelFile);
    await mkdir(dirname(resource), {recursive:true});
    await writeFile(resource, panel);
    if (values.emit !== "dir") {
      const tarball = join(staging, name);
      execFileSync("tar", ["-czf", tarball, "-C", staging, appId], {env: {...process.env, COPYFILE_DISABLE:"1"}});
      const archive = await readFile(tarball);
      const release = {version:manifest.version, archiveHash:sha256(archive), panelHash:sha256(panel), archive:archive.toString("base64")};
      const runtime = await readFile(new URL("./usb-install.mjs", import.meta.url), "utf8");
      const installer = "install-ical-calendar.mjs";
      const entry = "\ntry { await runUsbInstaller(" + JSON.stringify(release) + ", process.argv.slice(2)); }\ncatch (error) { console.error(error.message); process.exitCode = 1; }\n";
      await writeFile(join(staging,installer), "#!/usr/bin/env node\n" + runtime + entry, {mode:0o755});
      await rename(tarball, join(out,name));
      await rename(join(staging,installer), join(out,installer));
      console.log("Built " + join(out,name) + " and " + join(out,installer));
    }
    if (values.emit !== "tgz") {
      await rm(join(out,appId), {recursive:true,force:true});
      await rename(appDir,join(out,appId));
    }
  } finally { await rm(staging, {recursive:true,force:true}); }
}
await main();
