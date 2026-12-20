/*
 * effectcraft-recipes core: validate and apply recipes.
 * Written in plain ES5 so the same file runs inside EffectCraft's script engine and in Node.
 * Recipes are DATA. This file is the only code that touches a project, and it is installed by hand.
 */
var RecipeCore = (function () {
  var SCHEMA_VERSION = 1;
  var BASES = {
    width: "thisComp.width",
    height: "thisComp.height",
    min: "Math.min(thisComp.width, thisComp.height)",
    diagonal: "Math.sqrt(thisComp.width * thisComp.width + thisComp.height * thisComp.height)"
  };
  var CONTROL_TYPES = {
    slider: { match: "ADBE Slider Control", prop: "Slider" },
    checkbox: { match: "ADBE Checkbox Control", prop: "Checkbox" },
    angle: { match: "ADBE Angle Control", prop: "Angle" },
    color: { match: "ADBE Color Control", prop: "Color" }
  };
  var TARGETS = ["layer", "adjustment"];
  var STATUSES = ["draft", "tested", "stable"];
  var MAX_EXPR = 2000;

  // Expression safety policy. Human review of pull requests is the real gate; this is a backstop.
  var CHAR_OK = /^[A-Za-z0-9_ \t\r\n.,;:()\[\]{}+\-*\/%<>=!&|?"']*$/;
  var DENY = /\b(eval|Function|system|File|Folder|Socket|app|require|import|process|global|globalThis|window|document|constructor|prototype|__proto__|XMLHttpRequest|fetch|callSystem|alert|write|writeln|setTimeout|setInterval|evalFile|Object|Reflect|Proxy|Symbol)\b/;

  var ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  var NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,47}$/;
  var CTL_ID_RE = /^[a-z][A-Za-z0-9]{0,31}$/;
  var LABEL_RE = /^[A-Za-z0-9][A-Za-z0-9 _()%.\-]{0,39}$/;
  var PATH_RE = /^[A-Za-z0-9 _.\-]+(\/[A-Za-z0-9 _.\-]+)*$/;
  var PARAM_RE = /^[A-Za-z0-9 _.\-]+$/;
  var PLACEHOLDER_RE = /\{\{\s*([A-Za-z0-9_\-]+)\s*\}\}/g;

  function isNum(x) { return typeof x === "number" && isFinite(x); }
  function isArr(x) { return x instanceof Array; }

  function controlName(recipe, ctl) { return recipe.name + ": " + ctl.label; }

  function findControl(recipe, id) {
    for (var i = 0; i < recipe.controls.length; i++) { if (recipe.controls[i].id === id) return recipe.controls[i]; }
    return null;
  }

  // Replace {{basis}} and {{controlId}} with real expression text.
  function expand(recipe, expr) {
    return expr.replace(PLACEHOLDER_RE, function (m, key) {
      if (key === "basis") return "(" + BASES[recipe.basis] + ")";
      var c = findControl(recipe, key);
      if (!c) throw new Error("Unknown placeholder {{" + key + "}}");
      return 'effect("' + controlName(recipe, c) + '")("' + CONTROL_TYPES[c.type].prop + '")';
    });
  }

  function checkExpression(expr) {
    var p = [], m;
    if (typeof expr !== "string" || !expr.length) { p.push("expression must be a non-empty string"); return p; }
    if (expr.length > MAX_EXPR) p.push("expression is longer than " + MAX_EXPR + " characters");
    if (!CHAR_OK.test(expr)) p.push("expression uses a character outside the allowed set");
    if (/\/\/|\/\*/.test(expr)) p.push("comments are not allowed in expressions");
    m = expr.match(DENY);
    if (m) p.push("expression uses a blocked word: " + m[1]);
    return p;
  }

  function validate(r, folderName) {
    var errors = [], warnings = [], i, k, referenced = {};
    function err(m) { errors.push(m); }

    if (!r || typeof r !== "object" || isArr(r)) return { errors: ["recipe must be a JSON object"], warnings: warnings };

    if (r.schemaVersion !== SCHEMA_VERSION) err("schemaVersion must be " + SCHEMA_VERSION);
    if (typeof r.id !== "string" || !ID_RE.test(r.id)) err("id must be lowercase kebab-case, e.g. handheld-shake");
    else if (folderName && r.id !== folderName) err("id '" + r.id + "' must match its folder name '" + folderName + "'");
    if (typeof r.name !== "string" || !NAME_RE.test(r.name)) err("name must be 1-48 characters: letters, digits, space, _ or -");
    if (typeof r.description !== "string" || r.description.length < 10 || r.description.length > 300) err("description must be 10-300 characters");
    if (typeof r.category !== "string" || !NAME_RE.test(r.category)) err("category must be a short name (letters, digits, space, _ or -)");
    if (STATUSES.indexOf(r.status) < 0) err("status must be one of " + STATUSES.join(", "));
    if (typeof r.basis !== "string" || !BASES.hasOwnProperty(r.basis)) err("basis must be one of width, height, min, diagonal");
    if (TARGETS.indexOf(r.target) < 0) err("target must be 'layer' or 'adjustment'");

    // controls
    var ids = {};
    if (!isArr(r.controls)) err("controls must be an array (it can be empty)");
    else {
      for (i = 0; i < r.controls.length; i++) {
        var c = r.controls[i], at = "controls[" + i + "]";
        if (!c || typeof c !== "object") { err(at + " must be an object"); continue; }
        if (typeof c.id !== "string" || !CTL_ID_RE.test(c.id)) err(at + ".id must be camelCase letters and digits, starting with a letter");
        else if (c.id === "basis") err(at + ".id cannot be 'basis'");
        else if (ids[c.id]) err(at + ".id '" + c.id + "' is used twice");
        else ids[c.id] = true;
        if (typeof c.label !== "string" || !LABEL_RE.test(c.label)) err(at + ".label must be 1-40 characters: letters, digits, space, _ ( ) % . -");
        if (c.unit !== undefined && (typeof c.unit !== "string" || c.unit.length > 20)) err(at + ".unit must be a short string");
        if (typeof c.type !== "string" || !CONTROL_TYPES.hasOwnProperty(c.type)) { err(at + ".type must be one of slider, checkbox, angle, color"); continue; }
        if (c.type === "slider" || c.type === "angle") {
          if (!isNum(c["default"])) err(at + ".default must be a number");
          if (c.min !== undefined && !isNum(c.min)) err(at + ".min must be a number");
          if (c.max !== undefined && !isNum(c.max)) err(at + ".max must be a number");
          if (isNum(c.min) && isNum(c.max) && isNum(c["default"]) && (c["default"] < c.min || c["default"] > c.max)) err(at + ".default is outside min..max");
        } else if (c.type === "checkbox") {
          if (typeof c["default"] !== "boolean") err(at + ".default must be true or false");
        } else if (c.type === "color") {
          var d = c["default"];
          if (!isArr(d) || d.length !== 3 || !isNum(d[0]) || !isNum(d[1]) || !isNum(d[2]) || d[0] < 0 || d[0] > 1 || d[1] < 0 || d[1] > 1 || d[2] < 0 || d[2] > 1) err(at + ".default must be [r, g, b] with each value 0..1");
        }
      }
    }

    function checkExpr(label, expr) {
      var probs = checkExpression(expr), j, out;
      for (j = 0; j < probs.length; j++) err(label + ": " + probs[j]);
      if (probs.length) return;
      var m;
      PLACEHOLDER_RE.lastIndex = 0;
      while ((m = PLACEHOLDER_RE.exec(expr)) !== null) referenced[m[1]] = true;
      if (typeof r.name !== "string" || !isArr(r.controls) || typeof r.basis !== "string" || !BASES.hasOwnProperty(r.basis)) return;
      try { out = expand(r, expr); } catch (e) { err(label + ": " + e.message); return; }
      if (/\{\{|\}\}/.test(out)) { err(label + ": unresolved placeholder"); return; }
      probs = checkExpression(out);
      for (j = 0; j < probs.length; j++) err(label + " (after expanding placeholders): " + probs[j]);
    }

    // steps
    if (!isArr(r.steps) || !r.steps.length) err("steps must be a non-empty array");
    else {
      for (i = 0; i < r.steps.length; i++) {
        var s = r.steps[i], sat = "steps[" + i + "]";
        if (!s || typeof s !== "object") { err(sat + " must be an object"); continue; }
        if (s.kind === "expression") {
          if (typeof s.property !== "string" || !PATH_RE.test(s.property)) err(sat + ".property must be a path like 'ADBE Transform Group/ADBE Position'");
          checkExpr(sat + ".expression", s.expression);
        } else if (s.kind === "effect") {
          if (typeof s.effect !== "string" || !PARAM_RE.test(s.effect)) err(sat + ".effect must be an effect match name like 'ADBE Gaussian Blur 2'");
          if (s.name !== undefined && (typeof s.name !== "string" || !NAME_RE.test(s.name))) err(sat + ".name must be 1-48 characters: letters, digits, space, _ or -");
          if (!s.params || typeof s.params !== "object" || isArr(s.params)) err(sat + ".params must be an object of parameter name: expression");
          else for (k in s.params) {
            if (!s.params.hasOwnProperty(k)) continue;
            if (!PARAM_RE.test(k)) err(sat + ".params key '" + k + "' has characters that are not allowed");
            checkExpr(sat + ".params." + k, s.params[k]);
          }
        } else err(sat + ".kind must be 'expression' or 'effect'");
      }
    }

    // unused controls
    if (isArr(r.controls)) {
      for (i = 0; i < r.controls.length; i++) {
        var cc = r.controls[i];
        if (cc && typeof cc.id === "string" && !referenced[cc.id]) warnings.push("control '" + cc.id + "' is not used by any expression");
      }
    }

    // provenance and testing
    if (!isArr(r.sources) || !r.sources.length) err("sources must say where the technique comes from (for example 'Original recipe built from ...')");
    else for (i = 0; i < r.sources.length; i++) {
      if (typeof r.sources[i] !== "string" || r.sources[i].length < 5 || r.sources[i].length > 300) err("sources[" + i + "] must be 5-300 characters");
    }
    if (!isArr(r.tested)) err("tested must be an array (it can be empty)");
    else {
      for (i = 0; i < r.tested.length; i++) {
        var t = r.tested[i];
        if (!t || typeof t.width !== "number" || typeof t.height !== "number" || t.width % 1 || t.height % 1 || t.width < 1 || t.height < 1 || !isNum(t.frameRate) || t.frameRate <= 0) err("tested[" + i + "] needs integer width and height and a frameRate");
      }
      if ((r.status === "tested" || r.status === "stable") && r.tested.length < 2) err("status '" + r.status + "' needs at least 2 entries in tested");
    }

    return { errors: errors, warnings: warnings };
  }

  // ---- applying (needs the app's scripting object model) ----
  function effectsOf(layer) { return layer.property("ADBE Effect Parade") || layer.Effects; }

  function findEffect(layer, name) {
    var fx = effectsOf(layer);
    for (var i = 1; i <= fx.numProperties; i++) { if (fx.property(i).name === name) return fx.property(i); }
    return null;
  }

  function getProp(root, path) {
    var parts = path.split("/"), p = root;
    for (var i = 0; i < parts.length; i++) {
      p = p.property(parts[i]);
      if (!p) throw new Error("Property not found: " + path);
    }
    return p;
  }

  function setExpr(prop, text, where, notes) {
    prop.expression = text;
    var e = prop.expressionError;
    if (e) notes.push(where + ": " + e);
  }

  function applyToLayer(recipe, layer, notes) {
    var i, c, fx, kind, step, key, ctl;
    for (i = 0; i < recipe.controls.length; i++) {
      c = recipe.controls[i];
      kind = CONTROL_TYPES[c.type];
      fx = findEffect(layer, controlName(recipe, c));
      if (!fx) {
        fx = effectsOf(layer).addProperty(kind.match);
        fx.name = controlName(recipe, c);
        ctl = fx.property(kind.prop);
        if (c.type === "checkbox") ctl.setValue(c["default"] ? 1 : 0);
        else if (c.type === "color") ctl.setValue([c["default"][0], c["default"][1], c["default"][2], 1]);
        else ctl.setValue(c["default"]);
      }
    }
    for (i = 0; i < recipe.steps.length; i++) {
      step = recipe.steps[i];
      if (step.kind === "expression") {
        setExpr(getProp(layer, step.property), expand(recipe, step.expression), "steps[" + i + "] on " + layer.name, notes);
      } else {
        var fxName = step.name ? recipe.name + ": " + step.name : recipe.name + ": " + step.effect;
        fx = findEffect(layer, fxName);
        if (!fx) { fx = effectsOf(layer).addProperty(step.effect); fx.name = fxName; }
        for (key in step.params) {
          if (!step.params.hasOwnProperty(key)) continue;
          var prop = fx.property(key);
          if (!prop) throw new Error("Effect parameter not found: " + key);
          setExpr(prop, expand(recipe, step.params[key]), "steps[" + i + "]." + key + " on " + layer.name, notes);
        }
      }
    }
  }

  function makeAdjustment(comp, name) {
    var layer;
    try { layer = comp.layers.addSolid([1, 1, 1], name, comp.width, comp.height, 1, comp.duration); }
    catch (e) { layer = comp.layers.addSolid([1, 1, 1], name, comp.width, comp.height, 1); }
    layer.adjustmentLayer = true;
    return layer;
  }

  // Apply a validated recipe. layers: array of layers (ignored for target "adjustment").
  function apply(recipe, comp, layers) {
    var v = validate(recipe), notes = [], targets = [], i, names = [];
    if (v.errors.length) throw new Error("Invalid recipe: " + v.errors.join("; "));
    if (!comp) throw new Error("Open a composition first");
    app.beginUndoGroup("Apply recipe: " + recipe.name);
    try {
      if (recipe.target === "adjustment") targets.push(makeAdjustment(comp, recipe.name));
      else {
        if (!layers || !layers.length) throw new Error("Select at least one layer first");
        for (i = 0; i < layers.length; i++) targets.push(layers[i]);
      }
      for (i = 0; i < targets.length; i++) { applyToLayer(recipe, targets[i], notes); names.push(targets[i].name); }
    } finally { app.endUndoGroup(); }
    return { applied: names, notes: notes };
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    BASES: BASES,
    controlName: controlName,
    checkExpression: checkExpression,
    expand: expand,
    validate: validate,
    apply: apply
  };
})();
if (typeof module !== "undefined" && module.exports) { module.exports = RecipeCore; }
