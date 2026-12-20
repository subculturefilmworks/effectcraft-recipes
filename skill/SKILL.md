---
name: effectcraft-recipes
description: Apply, test and author resolution- and frame-rate-independent effect recipes in EffectCraft over MCP. Use when asked to apply a named recipe to layers or comps, or to add a new recipe to the effectcraft-recipes repo.
---

# EffectCraft recipes

Recipes are JSON data in `recipes/<id>/recipe.json`. One shared module, `src/core.js` (`RecipeCore`), validates and applies them. The ScriptUI panel and this skill use the same code, so they behave the same.

## Apply a recipe

1. Read `recipes/<id>/recipe.json` from the local clone of the repo.
2. Run `node tools/validate.js --show` there. Stop if the recipe fails. `--show` prints each expression after placeholders expand, which is what the app will run.
3. Call `run_script` with the contents of `src/core.js` followed by a call such as
   `RecipeCore.apply(recipe, app.project.activeItem, app.project.activeItem.selectedLayers)`,
   with the recipe object pasted in. Scripts cannot read files from disk unless the user has turned on Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network. Never change that setting yourself.
4. `apply` returns `{applied, notes}`. Any `notes` are expression errors. Report them.

Applying twice is safe: existing control effects are reused and expressions are rewritten.

## Check scaling

After applying, sample the driven property across 4 seconds in comps of different sizes and frame rates, for example 1920x1080 at 30, 3840x2160 at 24 and 1080x1920 at 60. Amplitudes should scale with the recipe's `basis`. Remove any test comps afterward.

## Author a new recipe

- Describe the recipe by behavior and build it from built-in effects and expressions. No custom effect code.
- Original work only. Do not copy another vendor's presets, parameter sets, names or code, and do not use their trademarks in names or descriptions.
- Put amounts in expressions as `{{basis}} * {{amount}} / 100` and frequencies in hertz, so they scale with the comp and the frame rate.
- Fill `sources` with where the technique comes from. Add `tested` entries only for sizes you actually ran. `status` is `draft` until it has at least 2 tested entries and the user has looked at it.
- Run `node tools/validate.js`, then `node tools/build.js` if `src/` changed.
- Do not commit or push unless the user asks.

## Limits in schema version 1

Control types are slider, checkbox, angle and color. Dropdown controls are not supported yet.
