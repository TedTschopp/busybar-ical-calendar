// This module also ships inside the standalone USB installer. It uses only Node built-ins.
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { gzipSync, gunzipSync } from "node:zlib";

export const appId = "app.mrlunev.ical_calendar";
export const panelFile = "resources/saved-calendars.html";
const dataRoot = "/ext/apps_data/js_apps";
const appData = dataRoot + "/" + appId;
const webRoot = "/ext/apps_assets/web_server/www";
export const begin = "<!-- " + appId + " web panel -->";
export const end = "<!-- end " + appId + " web panel -->";
export const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

async function request(device, method, path, {query, body, timeoutMs = 20000} = {}) {
  const url = new URL(path, device.base);
  url.search = new URLSearchParams(query);
  const headers = device.password ? {"X-API-Token": device.password} : {};
  if (body) headers["Content-Type"] = "application/octet-stream";
  const response = await fetch(url, {method, headers, body, redirect: "error", signal: AbortSignal.timeout(timeoutMs)});
  if (!response.ok) throw new Error(method + " " + path + " failed (HTTP " + response.status + ").");
  return response.json();
}

async function readFileOnBar(device, path) {
  const url = new URL("/api/storage/read", device.base);
  url.searchParams.set("path", path);
  const response = await fetch(url, {
    headers: device.password ? {"X-API-Token": device.password} : {},
    redirect: "error", signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("Could not read " + path + " (HTTP " + response.status + ").");
  return Buffer.from(await response.arrayBuffer());
}

function withoutPanel(html) {
  const start = html.indexOf(begin);
  const finish = html.indexOf(end);
  if (start < 0 && finish < 0) return html;
  if (start < 0 || finish < start || html.lastIndexOf(begin) !== start || html.lastIndexOf(end) !== finish) {
    throw new Error("The web page contains an incomplete calendar panel. Its existing contents were preserved.");
  }
  return html.slice(0, start) + html.slice(finish + end.length);
}

export async function writePanel(device, block) {
  const remove = block === null;
  const list = async path => (await request(device, "GET", "/api/storage/list", { query: { path } })).list;
  const read = path => readFileOnBar(device, path);
  async function write(path, bytes) {
    await request(device, "POST", "/api/storage/write", { query: { path }, body: bytes });
    if (!(await read(path)).equals(bytes)) throw new Error("The bar could not verify " + path + ".");
  }
  const servedHome = async () => {
    const response = await fetch(new URL("/", device.base), { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("The bar could not serve its home page.");
    return response.text();
  };

  const entries = await list(webRoot);
  const compressed = entries.some(file => file.name === "index.html.gz");
  const home = webRoot + (compressed ? "/index.html.gz" : "/index.html");
  const decode = bytes => (compressed ? gunzipSync(bytes) : bytes).toString("utf8");
  const encode = html => compressed ? gzipSync(html) : Buffer.from(html);
  const original = await read(home);
  const html = decode(original);
  const clean = withoutPanel(html);
  if (remove && html === clean) return console.log("The calendar web panel is already removed.");
  if (await servedHome() !== html || !clean.includes('id="__NUXT_DATA__"') || clean.split("</body>").length !== 2) {
    throw new Error("The bar is serving a different home-page format. Its web files were preserved.");
  }

  let updated = clean;
  if (!remove) {
    const { apps } = await request(device, "GET", "/api/apps/list");
    if (!apps.some(app => app.id === appId)) throw new Error("Install iCal Calendar on this bar first.");
    updated = clean.replace("</body>", () => block + "</body>");
    if (updated === html) return console.log("The calendar web panel is already installed.");
  }

  // Key the backup to the surrounding HTML. Removing the panel after a vendor
  // or owner edit must never roll that independent change back.
  const fingerprint = createHash("sha256").update(clean).digest("hex").slice(0, 24);
  const backupName = "web-home-" + fingerprint + (compressed ? ".gz" : ".html");
  const backup = appData + "/" + backupName;
  let replacement = encode(updated);
  let parent = "/ext/apps_data";
  let haveDirectory = true;
  for (const name of ["js_apps", appId]) {
    const exists = (await list(parent)).some(entry => entry.name === name && entry.type === "dir");
    parent += "/" + name;
    if (!exists && remove) { haveDirectory = false; break; }
    if (!exists) await request(device, "POST", "/api/storage/mkdir", { query: { path: parent } });
  }
  if (haveDirectory && (await list(appData)).some(entry => entry.name === backupName)) {
    const previous = await read(backup);
    if (decode(previous) !== clean) throw new Error("The home-page backup did not match the current page.");
    if (remove) replacement = previous;
  } else if (!remove) {
    await write(backup, clean === html ? original : encode(clean));
  }

  if (!(await read(home)).equals(original)) throw new Error("The home page changed on the bar. Run the command again.");
  try {
    await write(home, replacement);
    if (await servedHome() !== updated) throw new Error("The web server did not serve the updated page.");
  } catch (error) {
    // Restore a partial upload, but keep a complete page written by someone else.
    const latest = await read(home).catch(() => null);
    if (latest && !latest.equals(original) && !latest.equals(replacement)) {
      let otherPage;
      try { otherPage = decode(latest); } catch { /* A truncated gzip is recoverable. */ }
      if (otherPage?.includes("</html>")) throw new Error("The home page changed during installation. Preserved that change.");
    }
    try {
      await write(home, original);
    } catch {
      throw new Error(error.message + " Reconnect the bar to restore the saved home page from " + backup + ".");
    }
    throw new Error(error.message + " Restored the previous home page.");
  }
  console.log(remove ? "Removed the calendar web panel." : "Installed the calendar web panel. Reload Apps → iCal Calendar.");
}

async function ensureDirectory(device, parent, name) {
  const { list } = await request(device, "GET", "/api/storage/list", { query: { path: parent } });
  if (!list.some(item => item.name === name && item.type === "dir")) {
    await request(device, "POST", "/api/storage/mkdir", { query: { path: parent + "/" + name } });
  }
}

export async function prepareUpgrade(device) {
  const { apps } = await request(device, "GET", "/api/apps/list");
  if (!apps.some(app => app.id === appId)) return;
  const settings = await request(device, "GET", "/api/apps/settings", { query: { app_id: appId } });
  const slots = Object.fromEntries(Object.entries(settings.values).filter(([key]) => /^calendar_[1-9]\d*$/.test(key)));
  if (!Object.keys(slots).length) return;
  await ensureDirectory(device, "/ext/apps_data", "js_apps");
  await ensureDirectory(device, dataRoot, appId);
  const file = appData + "/numbered-calendars.json";
  const transfer = { version: 1, id: randomUUID(), values: slots };
  await request(device, "POST", "/api/storage/write", { query: { path: file }, body: Buffer.from(JSON.stringify(transfer)) });
  const check = await request(device, "GET", "/api/storage/read", { query: { path: file } });
  if (!isDeepStrictEqual(check, transfer)) throw new Error("The device could not verify the calendar migration file.");
  const count = Object.values(slots).filter(slot => slot.url?.trim()).length;
  console.log(`Prepared ${count} numbered calendar${count === 1 ? "" : "s"} for the update.`);
}

export async function installCalendar(device, archive, release) {
  if (sha256(archive) !== release.archiveHash) throw new Error("The app archive failed its checksum. Download the installer again.");
  const staged = await request(device, "POST", "/api/apps/stage", {body: archive, timeoutMs: 120000});
  if (staged.staged?.id !== appId || staged.staged.version !== release.version || !Number.isInteger(staged.install_key)) {
    throw new Error("The staged app did not match the expected iCal Calendar release.");
  }
  console.log("Staged iCal Calendar " + release.version + ".");
  await prepareUpgrade(device);
  await request(device, "POST", "/api/apps/install", {query: {install_key: staged.install_key}, timeoutMs: 120000});
  const {apps} = await request(device, "GET", "/api/apps/list");
  const app = apps.find(item => item.id === appId);
  if (app?.version !== release.version) throw new Error("The bar did not confirm the installed calendar version.");
  console.log("Installed iCal Calendar " + app.version + ".");
  if (release.panelHash) {
    // The firmware supplies the installed directory through the app's icon path.
    const suffix = "/" + appId + "/appmeta/icon_front_8x8.png";
    if (!app.icon_path?.startsWith("/ext/") || !app.icon_path.endsWith(suffix) || app.icon_path.split("/").includes("..")) {
      throw new Error("Could not locate the installed calendar resources on this firmware.");
    }
    const directory = app.icon_path.slice(0, app.icon_path.lastIndexOf("/appmeta/"));
    const bytes = await readFileOnBar(device, directory + "/" + panelFile);
    if (sha256(bytes) !== release.panelHash) throw new Error("The installed Saved calendars manager failed its checksum. Run the installer again.");
    await writePanel(device, bytes.toString("utf8"));
  }
  try {
    await request(device, "POST", "/api/apps/launch", {query: {app_id: appId}});
    console.log("Started iCal Calendar.");
  } catch (error) {
    console.log("Open iCal Calendar from Apps when ready. " + error.message);
  }
}

// The release build appends the verified payload and invokes this entry point.
export async function runUsbInstaller(release, args) {
  const {values} = parseArgs({args, options: {
    help: {type: "boolean", short: "h"}, version: {type: "boolean"},
    addr: {type: "string", default: "10.0.4.20"}, password: {type: "string"},
    "remove-manager": {type: "boolean"},
  }});
  if (values.help) {
    console.log("iCal Calendar " + release.version + " USB installer\n\nConnect BUSY Bar over USB, then run: node install-ical-calendar.mjs\n\n--addr HOST         Use a different bar address (default 10.0.4.20)\n--password VALUE    Password for a protected device connection\n--remove-manager    Restore the standard browser settings page\n--version           Show the bundled app version");
    return;
  }
  if (values.version) { console.log(release.version); return; }
  const base = new URL(values.addr.includes("://") ? values.addr : "http://" + values.addr);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password) throw new Error("Enter an HTTP or HTTPS device address.");
  const device = {base, password: values.password};
  if (values["remove-manager"]) return writePanel(device, null);
  console.log("Installing the calendar app and Saved calendars on " + base.host + "…");
  await installCalendar(device, Buffer.from(release.archive, "base64"), release);
}
