// The installer supplies the editable fields from this app's settings schema.
function savedCalendarPanel(fields, validSubscriptionLink) {
  const formSelector = '[data-id="apps-section-app.mrlunev.ical_calendar-settings"]';
  const appId = "app.mrlunev.ical_calendar";
  const directory = "/ext/apps_data/js_apps/" + appId + "/";
  const sessionKey = appId + ".pending-edit";
  let current;

  function element(tag, classes, text) {
    const node = document.createElement(tag);
    node.className = classes;
    if (text) node.textContent = text;
    return node;
  }

  function button(label, action, classes = "ical-btn") {
    const node = element("button", classes, label);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  function tell(node, message, tone = "") {
    if (node.textContent !== message) node.textContent = message;
    node.hidden = !message;
    node.dataset.tone = tone;
  }

  function calendarIdentity(row) {
    const identity = element("span", "ical-identity");
    const chosen = fields.emoji.options.find(option => option.value === row.fields?.emoji && option.value !== "auto");
    const emoji = chosen?.label.split(" ")[0] || "";
    const icon = element("span", "ical-icon", emoji);
    icon.setAttribute("aria-hidden", "true");
    if (!emoji) icon.append(element("span", "ical-calendar-glyph"));
    // The bar publishes a display label and preferences. Subscription URLs stay on the bar.
    const label = emoji && row.label.startsWith(emoji + " ") ? row.label.slice(emoji.length + 1) : row.label;
    const provider = / \(([^()]+)\)$/.exec(label);
    const text = element("span", "");
    text.append(element("span", "ical-name", provider ? label.slice(0, provider.index) : label));
    if (provider) text.append(element("span", "ical-provider", provider[1]));
    identity.append(icon, text);
    return identity;
  }

  function fieldRow(key, title, description, input) {
    const toggle = input.type === "checkbox";
    const row = element("div", toggle ? "ical-field ical-boolean" : "ical-field");
    const copy = element("div", "");
    const label = element("label", "ical-label", title);
    input.id = "ical-setting-" + key;
    label.htmlFor = input.id;
    copy.append(label);
    if (description) {
      const help = element("p", "ical-description", description);
      help.id = input.id + "-help";
      input.setAttribute("aria-describedby", help.id);
      copy.append(help);
    }
    row.append(copy);
    if (toggle) {
      const track = element("span", "ical-track");
      track.setAttribute("aria-hidden", "true");
      const wrapper = element("span", "ical-switch");
      wrapper.append(input, track);
      row.append(wrapper);
    } else if (input.tagName === "SELECT") {
      const wrapper = element("span", "ical-select");
      wrapper.append(input);
      row.append(wrapper);
    } else row.append(input);
    return row;
  }

  function fileUrl(action, filename) {
    return "/api/storage/" + action + "?" + new URLSearchParams({path: directory + filename});
  }

  async function request(url, options = {}) {
    const response = await fetch(url, {
      cache: "no-store", credentials: "same-origin", redirect: "error",
      signal: AbortSignal.timeout(10000), ...options,
    });
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403
        ? "Connect the bar over USB to manage saved calendars." : "The bar couldn’t complete the request.";
      throw Object.assign(new Error(message), {status: response.status});
    }
    return response;
  }

  async function readDirectory() {
    let response;
    try { response = await request(fileUrl("read", "saved-calendars.json")); }
    catch (error) {
      // A bar with the older app can still show its names-only download.
      if (error.status !== 400 && error.status !== 404) throw error;
      let text;
      try { text = await (await request(fileUrl("read", "saved-calendars.txt"))).text(); }
      catch (missing) {
        if (missing.status !== 400 && missing.status !== 404) throw missing;
        return {calendars: [], receipts: [], uninitialized: true};
      }
      const [heading, ...lines] = text.trimEnd().split(/\r?\n/);
      if (!/^(\d+) saved calendars?$/.test(heading) || parseInt(heading, 10) !== lines.length) throw new Error("Incomplete calendar list.");
      return {calendars: lines.map((line, i) => {
        const prefix = (i + 1) + ". ";
        if (!line.startsWith(prefix) || line.length === prefix.length) throw new Error("Incomplete calendar entry.");
        return {label: line.slice(prefix.length)};
      }), receipts: []};
    }
    const data = await response.json();
    if (data.version !== 1 || typeof data.revision !== "string" || !Array.isArray(data.receipts) ||
        !Array.isArray(data.calendars) || !data.calendars.every(row => typeof row?.label === "string" && row.fields)) {
      throw new Error("Couldn’t read the saved calendar settings. Refresh to try again.");
    }
    return data;
  }

  function mount(form) {
    const panel = element("section", "ical-manager");
    panel.setAttribute("aria-labelledby", "ical-saved-title");
    const header = element("div", "ical-header");
    const title = element("h2", "ical-heading", "Saved calendars");
    title.id = "ical-saved-title";
    const count = element("span", "ical-count");
    title.append(" ", count);
    const refresh = button("", () => void load(), "ical-btn ical-quiet ical-refresh");
    refresh.setAttribute("aria-label", "Refresh saved calendars");
    refresh.title = "Refresh saved calendars";
    const add = button("Add calendar", () => openEditor(), "ical-btn ical-primary ical-add");
    add.hidden = true;
    const back = button("Back to list", () => closeEditor(true));
    back.hidden = true;
    const headerActions = element("div", "ical-buttons");
    headerActions.append(refresh, add, back);
    header.append(title, headerActions);
    const status = element("p", "ical-status", "Loading saved calendars…");
    status.setAttribute("role", "status");
    const list = element("ol", "ical-list");
    list.setAttribute("role", "list");
    const editor = element("div", "");
    const feedback = element("p", "ical-feedback");
    feedback.hidden = true;
    feedback.setAttribute("role", "status");
    const pendingActions = element("div", "ical-buttons ical-pending");
    panel.append(header, status, list, editor, feedback, pendingActions);
    form.before(panel);

    let data, selected, pending, installedCanAdd, loadFailed = false, loading = false, sending = false, closed = false;
    let rowSignature = "";
    try {
      const stored = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
      if (stored && /^[a-f0-9]{32}$/.test(stored.id) && (stored.action === "add" || stored.command?.version === 1)) pending = stored;
    } catch { /* Storage can be unavailable in a private browser. */ }

    function updateView() {
      const canAdd = !!(data?.addRevision || installedCanAdd);
      // CSS hides only the firmware's calendar group. Its Vue controls and saved values stay intact.
      // If loading fails on entry or an older app only has a roster, the standard form remains usable.
      form.toggleAttribute("data-ical-managed", canAdd || !!selected || !!pending || (!data && !loadFailed));
      add.hidden = !canAdd || !!selected;
      add.disabled = !!pending;
      back.hidden = !selected;
      back.disabled = !!pending;
      list.hidden = !!selected || !data?.calendars.length;
      list.inert = !!pending;
    }

    function remember(value) {
      pending = value;
      updateView();
      try {
        // Keep only the receipt ID across reloads. An iCal link can contain a private access token.
        if (value) sessionStorage.setItem(sessionKey, JSON.stringify(value.command.action === "add"
          ? {id: value.id, at: value.at, action: "add"} : value));
        else sessionStorage.removeItem(sessionKey);
      } catch { /* The active tab still tracks the request. */ }
    }

    function closeEditor(focus) {
      const index = selected?.index;
      selected = undefined;
      editor.replaceChildren();
      updateView();
      if (focus) {
        const row = index === undefined ? null : list.children[Math.min(index, list.children.length - 1)]?.querySelector("button");
        (row || (add.hidden ? refresh : add)).focus();
      }
    }

    function applyResult() {
      if (!pending) return;
      const receipt = data.receipts.find(item => item.id === pending.id);
      if (receipt) {
        const adding = (pending.action || pending.command?.action) === "add";
        const messages = {saved: adding ? (receipt.duplicate ? "This calendar is already saved. Select it in the list to edit it." : "Calendar added.") : "Calendar changes saved.",
          removed: "Calendar removed from this bar.",
          changed: adding ? "A calendar was removed while you were adding. Check the list and save again." : "The saved list changed. Select the calendar again to use its latest settings.",
          invalid: adding ? "Check the iCal link and calendar settings, then try again." : "The bar couldn’t use these settings. Select the calendar and try again."};
        remember(null);
        pendingActions.replaceChildren();
        if (adding && selected && (receipt.status === "invalid" || receipt.status === "changed")) {
          selected.controls.disabled = false;
          selected.link.focus();
        } else closeEditor(true);
        const ok = receipt.status === "saved" || receipt.status === "removed";
        tell(feedback, messages[receipt.status] || "Check the current list before trying again.", ok ? "success" : "error");
      } else if (Date.now() - pending.at > 8000 && !pendingActions.childElementCount) {
        tell(feedback, "Waiting for iCal Calendar. If the app is closed, start it here to finish saving.");
        const start = button("Start iCal Calendar", async () => {
          start.disabled = true;
          try { await request("/api/apps/launch?app_id=" + appId, {method: "POST"}); await load(); }
          catch { tell(feedback, "Couldn’t start iCal Calendar. Check the connection and try again.", "error"); }
          finally { start.disabled = false; }
        });
        const retry = pending.command ? button("Retry submission", () => void sendPending()) : button("Enter link again", () => {
          remember(null);
          pendingActions.replaceChildren();
          openEditor();
        });
        pendingActions.append(start, retry);
      }
    }

    async function sendPending() {
      if (!pending?.command || sending) return;
      sending = true;
      const operation = pending;
      tell(feedback, "Waiting for the bar to apply your change…");
      try {
        await request(fileUrl("write", "web-edit-" + operation.id + ".json"), {
          method: "POST", headers: {"Content-Type": "application/octet-stream"}, body: JSON.stringify(operation.command),
        });
        if (!closed && pending === operation) {
          pendingActions.replaceChildren();
          if (data.uninitialized) {
            // A newly installed app has never had a chance to read its first request.
            try { await request("/api/apps/launch?app_id=" + appId, {method: "POST"}); }
            catch { /* The queued change can still be applied using the Start button. */ }
          }
        }
      } catch (error) {
        if (pending === operation && !closed) {
          if (error.status) {
            remember(null);
            pendingActions.replaceChildren();
            if (selected) selected.controls.disabled = false;
            tell(feedback, error.message, "error");
          } else {
            tell(feedback, "The connection was interrupted. Reconnect the bar and retry the same submission.", "error");
            pendingActions.replaceChildren(button("Retry submission", () => void sendPending()));
          }
        }
      } finally { sending = false; }
      if (!closed) void load();
    }

    function submit(action, values) {
      if (pending || !selected || (action !== "add" && data.revision !== selected.expected)) return;
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
      const command = action === "add"
        ? {version: 1, action, expected: data.addRevision || "initial", url: selected.link.value.trim(), fields: values}
        : {version: 1, action, expected: selected.expected, index: selected.index};
      if (action === "save") command.fields = values;
      remember({id, command, at: Date.now()});
      selected.controls.disabled = true;
      void sendPending();
    }

    function openEditor(index) {
      const adding = index === undefined;
      if (pending || !data || (adding ? add.hidden : !data.revision)) return;
      if (adding && selected?.link) { selected.link.focus(); return; }
      const row = data.calendars[index];
      tell(feedback, "");
      const editForm = element("form", "");
      editForm.autocomplete = "off";
      const controls = element("fieldset", "");
      const legend = element("legend", "ical-legend", adding ? "Add calendar" : "Edit " + row.label);
      const rows = element("div", "ical-fields");
      controls.append(legend, rows);
      let link;
      if (adding) {
        link = element("input", "ical-control");
        link.type = "password";
        link.required = true;
        link.inputMode = "url";
        link.spellcheck = false;
        link.autocomplete = "off";
        link.placeholder = "https://…";
        link.addEventListener("input", () => link.setCustomValidity(""));
        rows.append(fieldRow("link", "iCal link", "Paste the subscription link from your calendar service.", link));
      }
      const inputs = {};
      for (const [key, field] of Object.entries(fields)) {
        const input = element(field.type === "enum" ? "select" : "input", "ical-control");
        if (field.type === "enum") {
          for (const option of field.options) input.add(new Option(option.label, option.value));
        } else if (field.type === "boolean") {
          input.type = "checkbox";
          input.setAttribute("role", "switch");
          input.className = "";
        } else { input.type = "text"; input.maxLength = field.max_length; }
        input.name = key;
        const value = adding ? field.default : row.fields[key];
        if (field.type === "boolean") input.checked = value; else input.value = value;
        rows.append(fieldRow(key, field.label, field.description, input));
        inputs[key] = input;
      }
      const actions = element("div", "ical-actions");
      const save = element("button", "ical-btn ical-primary", adding ? "Save calendar" : "Save changes");
      save.type = "submit";
      const confirm = element("div", "ical-confirm");
      confirm.hidden = true;
      confirm.setAttribute("role", "group");
      confirm.setAttribute("aria-label", "Confirm removal");
      let keep;
      if (!adding) {
        const remove = button("Remove calendar…", () => {
          rows.hidden = true;
          actions.hidden = true;
          confirm.hidden = false;
          keep.focus();
        }, "ical-btn ical-remove");
        keep = button("Keep calendar", () => {
          confirm.hidden = true;
          rows.hidden = false;
          actions.hidden = false;
          remove.focus();
        });
        const choices = element("div", "ical-buttons");
        choices.append(keep, button("Remove from bar", () => submit("remove"), "ical-btn ical-danger"));
        confirm.append(element("p", "", "Remove " + row.label + " from this bar?"), choices);
        actions.append(remove);
      }
      actions.append(button("Cancel", () => closeEditor(true), "ical-btn ical-quiet"), save);
      controls.append(actions, confirm);
      editForm.append(controls);
      editForm.addEventListener("keydown", event => {
        if (event.key !== "Escape" || pending || event.target.tagName === "SELECT") return;
        event.preventDefault();
        if (confirm.hidden) closeEditor(true);
        else keep.click();
      });
      editForm.addEventListener("submit", event => {
        event.preventDefault();
        if (!confirm.hidden) return;
        if (adding && !validSubscriptionLink(link.value)) {
          link.setCustomValidity("Enter an iCal subscription link or demo.");
          link.reportValidity();
          return;
        }
        const values = {};
        for (const [key, input] of Object.entries(inputs)) values[key] = input.type === "checkbox" ? input.checked : input.value;
        submit(adding ? "add" : "save", values);
      });
      selected = {index, expected: data.revision, controls, link};
      editor.replaceChildren(editForm);
      updateView();
      (link || inputs.name).focus();
    }

    function renderRows() {
      const signature = JSON.stringify([data.revision, data.uninitialized, data.calendars.map(row => row.label)]);
      if (signature === rowSignature) return;
      rowSignature = signature;
      const items = document.createDocumentFragment();
      data.calendars.forEach((row, index) => {
        const item = element("li", "");
        const entry = data.revision ? button("", () => openEditor(index), "ical-row") : element("div", "ical-row");
        if (data.revision) entry.setAttribute("aria-label", row.label);
        entry.append(calendarIdentity(row));
        item.append(entry);
        items.append(item);
      });
      list.replaceChildren(items);
      count.textContent = data.uninitialized ? "" : "(" + data.calendars.length + ")";
    }

    async function load() {
      if (loading || closed) return;
      loading = true;
      try {
        const latest = await readDirectory();
        if (!latest.addRevision && installedCanAdd === undefined && !closed) {
          // An older report can outlive an app upgrade, and a fresh install has no report yet.
          try {
            const {apps} = await (await request("/api/apps/list")).json();
            const version = apps.find(app => app.id === appId)?.version || "";
            const [major, minor] = version.split(".").map(Number);
            installedCanAdd = major > 0 || (major === 0 && minor >= 6);
          } catch { /* Keep the available list visible and retry on the next refresh. */ }
        }
        if (closed) return;
        loadFailed = false;
        data = latest;
        renderRows();
        updateView();
        applyResult();
        if (selected && !selected.link && !pending && selected.expected !== data.revision) {
          closeEditor(true);
          tell(feedback, "The saved list changed. Select the calendar again to use its latest settings.", "error");
        }
        tell(status, data.uninitialized && installedCanAdd ? "The saved list will appear when iCal Calendar starts."
          : !data.revision ? "Start iCal Calendar 0.5.0 or later on the bar to edit these calendars."
          : data.calendars.length || selected ? "" : "No calendars saved yet.");
      } catch (error) {
        if (!closed) {
          loadFailed = true;
          updateView();
          tell(status, (data ? "Showing the last saved list. " : "") +
            (error.status === 403 || error.status === 401 ? error.message : "Couldn’t refresh. Check the connection to your bar."));
        }
      } finally { loading = false; }
    }

    function refreshVisible() { if (!document.hidden) void load(); }
    document.addEventListener("visibilitychange", refreshVisible);
    const timer = setInterval(refreshVisible, 3000);
    updateView();
    void load();
    return {form, panel, close() {
      closed = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
      form.removeAttribute("data-ical-managed");
      panel.remove();
    }};
  }

  function syncPage() {
    if (current?.form.isConnected && current.panel.isConnected) return;
    current?.close();
    const form = document.querySelector(formSelector);
    current = form ? mount(form) : undefined;
  }

  new MutationObserver(syncPage).observe(document.body, {childList: true, subtree: true});
  syncPage();
}
