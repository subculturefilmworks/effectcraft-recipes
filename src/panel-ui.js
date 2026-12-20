/*
 * EffectCraft Recipes panel.
 * Hard-wired to one repo. On load it keeps a private cache of that repo up to date
 * (git clone the first time, git pull --ff-only afterwards) and lists the recipes in it.
 * Only recipe DATA updates this way. The panel code itself changes only when you reinstall it.
 */
(function (thisObj) {
  var REPO_URL = "https://github.com/OWNER/effectcraft-recipes.git"; // set to your repo before building
  var BRANCH = "main";
  var SECTION = "EffectCraftRecipes";

  function getSetting(key, fallback) {
    try { if (app.settings.haveSetting(SECTION, key)) return app.settings.getSetting(SECTION, key); } catch (e) {}
    return fallback;
  }
  function putSetting(key, value) { try { app.settings.saveSetting(SECTION, key, String(value)); } catch (e) {} }

  function sh(cmd) {
    if (typeof system === "undefined" || !system.callSystem) return "shell commands are unavailable";
    return String(system.callSystem(cmd + " 2>&1")).replace(/\s+$/, "");
  }
  function firstLine(s) { return String(s).split(/\r?\n/)[0].substring(0, 120); }
  function pathSafe(p) { return !/["`$\\]/.test(p); }

  function cacheDir() {
    var base;
    try { base = Folder.userData.fsName; } catch (e) { base = Folder.myDocuments.fsName; }
    return base + "/EffectCraft/RecipesCache";
  }
  function activeRepo() {
    var custom = getSetting("repoPath", "");
    return custom ? custom : cacheDir();
  }

  var NET = '-c http.lowSpeedLimit=1000 -c http.lowSpeedTime=15 ';
  function sync() {
    if (getSetting("repoPath", "")) return { ok: true, msg: "Using your local folder (no auto-update)" };
    if (REPO_URL.indexOf("OWNER") >= 0) return { ok: false, msg: "Repo URL is not set in this panel build" };
    var dir = cacheDir();
    if (!pathSafe(dir)) return { ok: false, msg: "Cache folder path has characters I won't run a command with" };
    if (!new Folder(dir + "/.git").exists) {
      var parent = new Folder(dir).parent;
      if (parent && !parent.exists) parent.create();
      var out = sh("git " + NET + "clone --depth 1 --branch " + BRANCH + ' "' + REPO_URL + '" "' + dir + '"');
      return new Folder(dir + "/.git").exists ? { ok: true, msg: "Downloaded recipes" } : { ok: false, msg: "Could not download: " + firstLine(out) };
    }
    var before = sh('git -C "' + dir + '" rev-parse --short HEAD');
    var res = sh('git -C "' + dir + '" ' + NET + "pull --ff-only");
    var after = sh('git -C "' + dir + '" rev-parse --short HEAD');
    if (/fatal|error|could not|unable/i.test(res)) return { ok: false, msg: "Offline or update failed, using saved recipes" };
    return { ok: true, msg: before === after ? "Recipes up to date (" + after + ")" : "Updated " + before + " to " + after };
  }

  function readText(f) {
    f.encoding = "UTF-8";
    if (!f.open("r")) return null;
    var t = f.read();
    f.close();
    return t;
  }

  function loadAll(repo) {
    var out = [], root = new Folder(repo + "/recipes");
    if (!root.exists) return out;
    var dirs = root.getFiles(function (f) { return f instanceof Folder; });
    for (var i = 0; i < dirs.length; i++) {
      var item = { folder: dirs[i].name, recipe: null, problems: [] };
      var f = new File(dirs[i].fsName + "/recipe.json");
      var txt = f.exists ? readText(f) : null;
      if (txt === null) item.problems.push("recipe.json is missing");
      else {
        try {
          item.recipe = JSON.parse(txt);
          item.problems = RecipeCore.validate(item.recipe, dirs[i].name).errors;
        } catch (e) { item.problems.push("invalid JSON: " + e.message); }
      }
      out.push(item);
    }
    return out;
  }

  // ---- UI ----
  var win = (thisObj instanceof Panel) ? thisObj : new Window("palette", "EffectCraft Recipes", undefined, { resizeable: true });
  win.orientation = "column";
  win.alignChildren = ["fill", "top"];
  win.spacing = 6;

  var list = win.add("listbox", undefined, [], { multiselect: false });
  list.preferredSize = [260, 150];
  var info = win.add("statictext", undefined, "", { multiline: true });
  info.preferredSize = [260, 56];
  var row = win.add("group");
  var applyBtn = row.add("button", undefined, "Apply");
  var updateBtn = row.add("button", undefined, "Update");
  var localBtn = row.add("button", undefined, "Local folder...");
  var auto = win.add("checkbox", undefined, "Check for updates on startup");
  auto.value = getSetting("autoUpdate", "true") === "true";
  var status = win.add("statictext", undefined, "", { truncate: "end" });

  var items = [];
  function refreshList() {
    items = loadAll(activeRepo());
    list.removeAll();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var label = it.recipe && it.recipe.name ? it.recipe.name : it.folder;
      if (it.problems.length) label += "  (invalid)";
      else if (it.recipe.status && it.recipe.status !== "stable") label += "  [" + it.recipe.status + "]";
      list.add("item", label);
    }
    info.text = items.length ? "Select a recipe." : "No recipes found yet.";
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

  function runSync() {
    status.text = "Checking for updates...";
    var r = sync();
    status.text = r.msg;
    refreshList();
  }
  updateBtn.onClick = runSync;

  localBtn.onClick = function () {
    var f = Folder.selectDialog("Choose your local effectcraft-recipes folder (cancel to go back to the automatic copy)");
    putSetting("repoPath", f ? f.fsName : "");
    status.text = f ? "Using your local folder" : "Back to the automatic copy";
    refreshList();
  };

  auto.onClick = function () { putSetting("autoUpdate", auto.value); };

  win.layout.layout(true);
  if (win instanceof Window) win.show();

  refreshList();
  if (auto.value) runSync();
})(this);
