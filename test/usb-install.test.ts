import test from "node:test";
import assert from "node:assert/strict";
import { appId, installCalendar, panelFile, sha256 } from "../tools/usb-install.mjs";
import { panelPayload } from "../tools/panel-payload.mjs";

test("the combined installer verifies both payloads, migrates old feeds before updating and enables the packaged manager", async t => {
  const device = { base: new URL("http://busybar.test") };
  const archive = Buffer.from("test package bytes");
  const panel = Buffer.from(await panelPayload());
  const version = "0.7.0";
  const release = { version, archiveHash: sha256(archive), panelHash: sha256(panel) };
  const appDir = "/ext/user_assets/" + appId;
  const data = "/ext/apps_data/js_apps/" + appId;
  const web = "/ext/apps_assets/web_server/www/index.html";
  const source = '<html><body><div id="__NUXT_DATA__"></div></body></html>';
  const legacy = { calendar_2: { url: "https://example.test/calendar.ics", name: "Work" } };
  const files = new Map([[web, Buffer.from(source)]]);
  const transfer = data + "/numbered-calendars.json";
  const written: string[] = [];
  const requests: string[] = [];
  let current = "0.1.0";
  let stagedId = appId;
  let installedPanel = Buffer.from("incomplete panel");
  t.mock.method(globalThis, "fetch", async (address: URL, options?: RequestInit) => {
    const url = new URL(address);
    const path = url.searchParams.get("path") || "";
    requests.push(url.pathname);
    switch (url.pathname) {
      case "/api/apps/stage":
        assert.deepEqual(options?.body, archive);
        return Response.json({ staged: { id: stagedId, version }, install_key: 42 });
      case "/api/apps/list":
        return Response.json({ apps: [{ id: appId, version: current, icon_path: appDir + "/appmeta/icon_front_8x8.png" }] });
      case "/api/apps/settings":
        return Response.json({ values: current === version ? { general: {} } : { ...legacy, general: {} } });
      case "/api/apps/install":
        assert.equal(url.searchParams.get("install_key"), "42");
        assert.deepEqual(JSON.parse(files.get(transfer)!.toString()).values, legacy);
        current = version;
        files.set(appDir + "/" + panelFile, installedPanel);
        return Response.json({});
      case "/api/apps/launch":
        assert.ok(files.get(web)!.toString().includes(panel.toString()));
        return Response.json({});
      case "/api/storage/list":
        return Response.json({ list: [...files.keys()].filter(key => key.startsWith(path + "/")).map(key => {
          const parts = key.slice(path.length + 1).split("/");
          return { name: parts[0], type: parts.length > 1 ? "dir" : "file" };
        }) });
      case "/api/storage/mkdir": return Response.json({});
      case "/api/storage/write":
        written.push(path);
        files.set(path, Buffer.from(options?.body as Uint8Array));
        return Response.json({});
      case "/api/storage/read": return new Response(files.get(path), { status: files.has(path) ? 200 : 404 });
      case "/": return new Response(files.get(web));
      default: throw new Error("Unexpected installer request " + url.pathname);
    }
  });

  await assert.rejects(installCalendar(device, Buffer.from("damaged"), release), /archive failed its checksum/);
  assert.deepEqual(requests, []);
  stagedId = "other.app";
  await assert.rejects(installCalendar(device, archive, release), /staged app did not match/);
  assert.deepEqual(requests, ["/api/apps/stage"]);

  stagedId = appId;
  await assert.rejects(installCalendar(device, archive, release), /manager failed its checksum/);
  assert.deepEqual(written, [transfer]);
  assert.equal(files.get(web)!.toString(), source);
  assert.ok(!requests.includes("/api/apps/launch"));

  installedPanel = panel;
  await installCalendar(device, archive, release);
  assert.equal(requests.at(-1), "/api/apps/launch");
  assert.equal(files.get(web)!.toString(), source.replace("</body>", () => panel + "</body>"));
  const writesAfterInstall = [...written];
  await installCalendar(device, archive, release);
  assert.deepEqual(written, writesAfterInstall);
});
