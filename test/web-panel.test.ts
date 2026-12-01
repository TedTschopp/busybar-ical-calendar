import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
import { updatePanel } from "../tools/web-panel.mjs";

const app = "app.mrlunev.ical_calendar";
const data = "/ext/apps_data/js_apps/" + app;
const root = "/ext/apps_assets/web_server/www";
const home = root + "/index.html.gz";
const landing = '<html><body><div id="__NUXT_DATA__"></div></body></html>';

test("install, retry, rollback and removal preserve the bar's existing web page and calendar data", async (t) => {
  const original = gzipSync(landing, { level: 1 });
  const files = new Map<string, Buffer>([[home, original], [data + "/saved-calendars.txt", Buffer.from("0 saved calendars\n")]]);
  const device = { base: new URL("http://busybar.test") };
  let writes = 0;
  let breakNextUpload = false;
  t.mock.method(globalThis, "fetch", async (address: URL, options?: RequestInit) => {
    const url = new URL(address);
    const path = url.searchParams.get("path") || "";
    switch (url.pathname) {
      case "/": return new Response(gunzipSync(files.get(home)!).toString());
      case "/api/apps/list": return Response.json({ apps: [{ id: app }] });
      case "/api/storage/list": {
        const list = [...files.keys()].filter(key => key.startsWith(path + "/")).map(key => {
          const rest = key.slice(path.length + 1).split("/");
          return { name: rest[0], type: rest.length > 1 ? "dir" : "file" };
        });
        return Response.json({ list });
      }
      case "/api/storage/read": return new Response(files.get(path), { status: files.has(path) ? 200 : 404 });
      case "/api/storage/write": {
        assert.ok(path === home || path.startsWith(data + "/web-home-"));
        const bytes = Buffer.from(options?.body as Uint8Array);
        files.set(path, breakNextUpload && path === home ? bytes.subarray(0, 12) : bytes);
        if (path === home) breakNextUpload = false;
        writes++;
        return Response.json({});
      }
      default: throw new Error("Unexpected request " + url.pathname);
    }
  });
  breakNextUpload = true;
  await assert.rejects(updatePanel(device, false), /Restored the previous home page/);
  assert.deepEqual(files.get(home), original);
  await updatePanel(device, false);
  const installed = gunzipSync(files.get(home)!).toString();
  assert.ok(installed.includes("saved-calendars.txt"));
  assert.equal(installed.split("<!-- " + app + " web panel -->").length, 2);
  const styles = installed.match(/<style>([\s\S]*?)<\/style>/)![1];
  assert.ok(styles.includes('[data-id="apps-section-' + app + '-settings"][data-ical-managed] [data-id="app-settings-group-manage_calendars"]'));
  assert.doesNotMatch(styles, /app-settings-group-(availability|general)/);
  const initialWrites = writes;
  await updatePanel(device, false);
  assert.equal(writes, initialWrites);
  // Upgrade a bar whose old home-page patch only contained the plain saved list.
  const previous = landing.replace("</body>", "<!-- " + app + " web panel --><script>/* previous editor */</script><!-- end " + app + " web panel --></body>");
  files.set(home, gzipSync(previous));
  await updatePanel(device, false);
  assert.equal(gunzipSync(files.get(home)!).toString(), installed);
  await updatePanel(device, true);
  assert.deepEqual(files.get(home), original);

  files.set(home, gzipSync(installed.replace("<html>", '<html lang="fr">')));
  await updatePanel(device, true);
  assert.equal(gunzipSync(files.get(home)!).toString(), landing.replace("<html>", '<html lang="fr">'));
  assert.equal(files.get(data + "/saved-calendars.txt")?.toString(), "0 saved calendars\n");
});
