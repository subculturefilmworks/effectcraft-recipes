/*
 * EffectCraft Recipes panel.
 *
 * Recipes are DATA in a signed bundle. The panel ships with one built in, so it works with no network.
 * Two ways to get newer recipes, both checked against the author's public key before anything is used:
 *   Update  fetches the latest bundle over plain HTTP (EffectCraft scripts have no HTTPS) from the sources below.
 *   Import  loads a recipes-bundle.json you downloaded from the releases page.
 * A bundle must carry a higher version number than the one in use, so old bundles cannot be replayed.
 * Only recipe data updates this way. The panel code itself changes only when you reinstall it.
 */
(function (thisObj) {
  var PUBLIC_KEY_B64 = "__PUBLIC_KEY__";
  var EMBEDDED_BUNDLE = __EMBEDDED_BUNDLE__;
  var RELEASES_URL = "https://github.com/subculturefilmworks/effectcraft-recipes/releases";
  // Plain-HTTP sources, tried in order. Add a mirror here and ship a new panel build if one ever goes away.
  var SOURCES = [
    { host: "raw.githack.com", path: "/subculturefilmworks/effectcraft-recipes/main/dist/recipes-bundle.json" }
  ];
  var FORMAT = "effectcraft-recipes-bundle";
  var SECTION = "EffectCraftRecipes";
  var MAX_BUNDLE = 2000000;

  // ---- settings ----
  function getSetting(key, fallback) {
    try { if (app.settings.haveSetting(SECTION, key)) return app.settings.getSetting(SECTION, key); } catch (e) {}
    return fallback;
  }
  function putSetting(key, value) { try { app.settings.saveSetting(SECTION, key, String(value)); return true; } catch (e) { return false; } }
  function firstLine(s) { return String(s).split(/\r?\n/)[0].substring(0, 220); }

  // ---- bytes ----
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function b64decode(s) {
    var out = [], bits = 0, n = 0, i, v;
    s = String(s).replace(/=+$/, "");
    for (i = 0; i < s.length; i++) {
      v = B64.indexOf(s.charAt(i));
      if (v < 0) return null;
      bits = ((bits << 6) | v) & 0xffffff;
      n += 6;
      if (n >= 8) { n -= 8; out.push((bits >> n) & 255); }
    }
    return new Uint8Array(out);
  }
  // The payload is plain ASCII by construction (the signer escapes everything else), so reject anything else.
  function asciiBytes(s) {
    var out = new Uint8Array(s.length), i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c > 126) return null;
      out[i] = c;
    }
    return out;
  }

  // ---- verifying a bundle ----
  // Returns { ok, version, items, built, message }. items = [{ recipe, problems }]
  function openBundle(text) {
    if (typeof text !== "string" || !text.length) return { ok: false, message: "That file is empty." };
    if (text.length > MAX_BUNDLE) return { ok: false, message: "That file is too large to be a recipe bundle." };
    if (!PUBLIC_KEY_B64) return { ok: false, message: "This panel was built without a signing key, so it cannot verify bundles." };
    var b;
    try { b = JSON.parse(text); } catch (e) { return { ok: false, message: "That is not a recipe bundle (not valid JSON)." }; }
    if (!b || b.format !== FORMAT || typeof b.payload !== "string" || typeof b.sig !== "string") return { ok: false, message: "That is not an EffectCraft recipe bundle." };
    var pub = b64decode(PUBLIC_KEY_B64), sig = b64decode(b.sig), msg = asciiBytes(b.payload);
    if (!pub || pub.length !== 32 || !sig || sig.length !== 64 || !msg) return { ok: false, message: "The bundle's signature is malformed." };
    var good = false;
    try { good = nacl.sign.detached.verify(msg, sig, pub); } catch (e) { good = false; }
    if (!good) return { ok: false, message: "Signature check failed. This bundle was not signed by the recipe author, so it was ignored." };
    var p;
    try { p = JSON.parse(b.payload); } catch (e) { return { ok: false, message: "The bundle contents are unreadable." }; }
    if (!p || typeof p.bundleVersion !== "number" || p.bundleVersion < 1 || !(p.recipes instanceof Array)) return { ok: false, message: "The bundle contents are malformed." };
    var items = [], i, r, v;
    for (i = 0; i < p.recipes.length; i++) {
      r = p.recipes[i];
      v = RecipeCore.validate(r, r && r.id);
      items.push({ recipe: r, problems: v.errors });
    }
    return { ok: true, version: p.bundleVersion, items: items, built: p.built || "" };
  }

  // The recipes in use: the built-in bundle, or a newer one you updated or imported (re-checked every start).
  var active = { version: 0, items: [], source: "none", built: "" };
  function loadActive() {
    var built = EMBEDDED_BUNDLE ? openBundle(EMBEDDED_BUNDLE) : { ok: false };
    var stored = getSetting("bundle", "");
    var upd = stored ? openBundle(stored) : { ok: false };
    if (built.ok) active = { version: built.version, items: built.items, source: "built in", built: built.built };
    else active = { version: 0, items: [], source: "none", built: "" };
    if (upd.ok && upd.version > active.version) active = { version: upd.version, items: upd.items, source: "updated", built: upd.built };
  }

  // Accept bundle text if it verifies and is newer than what is in use. Returns a message for the status line.
  function adopt(text) {
    var r = openBundle(text);
    if (!r.ok) return { changed: false, message: r.message };
    if (r.version <= active.version) {
      return { changed: false, message: r.version === active.version ? "Already up to date (version " + active.version + ")." : "That bundle (version " + r.version + ") is older than the one in use (version " + active.version + "), so it was ignored." };
    }
    if (!putSetting("bundle", text)) return { changed: false, message: "Could not save the update in EffectCraft's settings." };
    var was = active.version;
    loadActive();
    return { changed: true, message: "Updated recipes: version " + was + " to " + active.version + "." };
  }

  // ---- plain HTTP over a raw socket ----
  function httpGet(host, path, seconds) {
    var s = new Socket(), data = "", chunk, start = new Date().getTime(), limit = (seconds || 10) * 1000;
    s.timeout = seconds || 10;
    s.encoding = "BINARY";
    if (!s.open(host + ":80", "BINARY")) { var ce = new Error("could not connect to " + host); ce.net = true; throw ce; }
    try {
      s.write("GET " + path + " HTTP/1.1\r\nHost: " + host + "\r\nUser-Agent: EffectCraftRecipes/1\r\nAccept: */*\r\nConnection: close\r\n\r\n");
      while (data.length < MAX_BUNDLE + 20000) {
        chunk = s.read(65536);
        if (chunk && chunk.length) data += chunk;
        else if (s.eof) break;
        else if (new Date().getTime() - start > limit) { var te = new Error("timed out waiting for " + host); te.net = true; throw te; }
      }
    } finally { try { s.close(); } catch (e) {} }
    var cut = data.indexOf("\r\n\r\n");
    if (cut < 0) throw new Error("no response from " + host);
    var head = data.substring(0, cut), body = data.substring(cut + 4);
    var m = /^HTTP\/1\.[01] (\d{3})/.exec(head);
    if (!m) throw new Error("unexpected reply from " + host);
    var code = parseInt(m[1], 10);
    if (code !== 200) {
      var he = new Error(code === 404 ? "no bundle has been published at " + host + " yet" : host + " answered " + code + (code >= 300 && code < 400 ? " (a redirect, likely to HTTPS)" : ""));
      he.http = code;
      throw he;
    }
    if (/transfer-encoding:\s*chunked/i.test(head)) {
      var out = "", pos = 0, nl, size;
      while (pos < body.length) {
        nl = body.indexOf("\r\n", pos);
        if (nl < 0) break;
        size = parseInt(body.substring(pos, nl).split(";")[0], 16);
        if (isNaN(size)) throw new Error("garbled reply from " + host);
        if (size === 0) break;
        out += body.substring(nl + 2, nl + 2 + size);
        pos = nl + 2 + size + 2;
      }
      return out;
    }
    var cl = /content-length:\s*(\d+)/i.exec(head);
    if (cl && parseInt(cl[1], 10) !== body.length) throw new Error("incomplete download from " + host);
    return body;
  }

  function checkForUpdate() {
    var first = null, i, text;
    for (i = 0; i < SOURCES.length; i++) {
      try {
        text = httpGet(SOURCES[i].host, SOURCES[i].path, 10);
        return adopt(text);
      } catch (e) { if (!first) first = e; }
    }
    var hint = (first && first.net) ? " Check Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network, or use Import." : " You can still use Import.";
    return { changed: false, message: "Could not update: " + firstLine(first ? first.message : "no update source") + "." + hint };
  }

  function readText(f) {
    f.encoding = "UTF-8";
    if (!f.open("r")) return null;
    var t = f.read();
    f.close();
    return t;
  }

  function openReleasesPage() {
    try {
      var windows = /windows/i.test(String($.os || ""));
      var base = "/tmp";
      try { if (Folder.temp && Folder.temp.fsName) base = Folder.temp.fsName; } catch (e) {}
      var f = new File(base + (windows ? "/ec-recipes-releases.url" : "/ec-recipes-releases.webloc"));
      if (!f.open("w")) return false;
      f.write(windows
        ? "[InternetShortcut]\r\nURL=" + RELEASES_URL + "\r\n"
        : '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>URL</key><string>' + RELEASES_URL + "</string></dict></plist>\n");
      f.close();
      return f.execute() === true;
    } catch (e) { return false; }
  }

  // ---- UI ----
  var win = (thisObj instanceof Panel) ? thisObj : new Window("palette", "EffectCraft Recipes", undefined, { resizeable: true });
  win.orientation = "column";
  win.alignChildren = ["fill", "top"];
  win.spacing = 6;

  var list = win.add("listbox", undefined, [], { multiselect: false });
  list.preferredSize = [260, 140];
  var info = win.add("statictext", undefined, "", { multiline: true });
  info.preferredSize = [260, 52];
  var row = win.add("group");
  var applyBtn = row.add("button", undefined, "Apply");
  var updateBtn = row.add("button", undefined, "Update");
  var importBtn = row.add("button", undefined, "Import...");
  var auto = win.add("checkbox", undefined, "Check for updates on startup");
  auto.value = getSetting("autoUpdate", "true") === "true";
  var linkRow = win.add("group");
  linkRow.add("statictext", undefined, "Releases:");
  var linkBox = linkRow.add("edittext", undefined, RELEASES_URL, { readonly: true });
  linkBox.preferredSize = [150, 22];
  var openBtn = linkRow.add("button", undefined, "Open");
  var versionLine = win.add("statictext", undefined, "", { truncate: "end" });
  versionLine.preferredSize = [260, 16];
  var status = win.add("statictext", undefined, "", { multiline: true });
  status.preferredSize = [260, 44];

  var items = [];
  function refreshList() {
    items = active.items;
    list.removeAll();
    var i, it, label;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      label = it.recipe && it.recipe.name ? it.recipe.name : "(unnamed)";
      if (it.problems.length) label += "  (invalid)";
      else if (it.recipe.status && it.recipe.status !== "stable") label += "  [" + it.recipe.status + "]";
      list.add("item", label);
    }
    info.text = items.length ? "Select a recipe." : "No recipes available. Try Update or Import.";
    versionLine.text = active.source === "none" ? "No recipes loaded" : "Recipes version " + active.version + " (" + active.source + (active.built ? ", " + active.built : "") + ")";
  }

  function selected() { return list.selection ? items[list.selection.index] : null; }

  list.onChange = function () {
    var it = selected();
    if (!it) { info.text = ""; return; }
    if (it.problems.length) { info.text = "Cannot use this recipe: " + it.problems[0]; return; }
    var r = it.recipe;
    info.text = r.description + "\n" + (r.target === "adjustment" ? "Adds an adjustment layer." : "Applies to selected layers.");
  };

  applyBtn.onClick = function () {
    var it = selected();
    if (!it) { status.text = "Pick a recipe first."; return; }
    if (it.problems.length) { status.text = "This recipe failed validation."; return; }
    var comp = app.project ? app.project.activeItem : null;
    if (!comp || !comp.layers) { status.text = "Open a composition first."; return; }
    try {
      var res = RecipeCore.apply(it.recipe, comp, comp.selectedLayers);
      status.text = "Applied to " + res.applied.length + " layer(s)" + (res.notes.length ? " - " + res.notes[0] : "");
    } catch (e) { status.text = firstLine(e.message); }
  };

  function runUpdate(quiet) {
    status.text = "Checking for updates...";
    var r;
    try { r = checkForUpdate(); } catch (e) { r = { changed: false, message: firstLine(e.message) }; }
    status.text = (quiet && !r.changed && /Already up to date/.test(r.message)) ? "Recipes are up to date." : firstLine(r.message);
    if (r.changed) refreshList();
  }
  updateBtn.onClick = function () { runUpdate(false); };

  importBtn.onClick = function () {
    var f;
    try { f = new File().openDlg("Choose recipes-bundle.json", "JSON:*.json,All files:*.*"); } catch (e) { f = null; }
    if (!f) { status.text = "Import cancelled."; return; }
    var text = readText(f);
    var r = adopt(text === null ? "" : text);
    status.text = firstLine(r.message);
    if (r.changed) refreshList();
  };

  openBtn.onClick = function () {
    status.text = openReleasesPage() ? "Opened the releases page." : "Could not open a browser. Copy the link from the box.";
  };

  auto.onClick = function () { putSetting("autoUpdate", auto.value); };

  win.layout.layout(true);
  if (win instanceof Window) win.show();

  loadActive();
  refreshList();
  if (auto.value) runUpdate(true);
})(this);
