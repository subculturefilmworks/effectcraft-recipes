# effectcraft-recipes

Shareable effect recipes for [EffectCraft](https://github.com/storytold/effectcraft). A recipe is a small JSON file that sets up built-in effects and expressions with controls, scaled by the comp's size and frame rate. The same recipe works at 1080p, 4K and vertical, and at any frame rate.

This is an unofficial community project. It is not made or endorsed by the EffectCraft authors.

## How it works

- **Recipes are data.** Each `recipes/<id>/recipe.json` lists controls (sliders, checkboxes, angles, colors) and the expressions they drive.
- **Amounts scale with the comp.** Expressions use `{{basis}}` (comp width, height, shorter side or diagonal) and times in seconds or hertz, never fixed pixels or frames.
- **One core, three ways in.**
  - A **ScriptUI panel** (`dist/RecipeManager.jsx`) lists recipes and applies them to the selected layers.
  - **Claude over MCP** uses `skill/SKILL.md` and the same `src/core.js`.
  - `npm run validate` checks every recipe before it is merged.

## Install the panel

1. Run `node tools/build.js --repo https://github.com/YOU/effectcraft-recipes.git` to bake in the repo URL (or edit `REPO_URL` in `src/panel-ui.js`). Needs Node 18 or newer. No packages to install.
2. In EffectCraft, choose the **Install ScriptUI Panel** command and pick `dist/RecipeManager.jsx`.
3. Open the panel. On load it keeps a private copy of this repo up to date with `git pull --ff-only` and lists the recipes.

**Requirements:** Git installed and on the path, and EffectCraft's Preferences > Scripting & Expressions > **Allow Scripts to Write Files and Access Network** turned on. Scripts are sandboxed to their own folder without it, and the panel needs it to download and read recipes. The panel never writes outside its cache folder.

## What updates automatically

Recipes (data) update when you open the panel. The panel code does not. When `dist/RecipeManager.jsx` changes, reinstall it by hand, so a merged change can never push new code into your editor.

## Use a recipe

Select layers, pick a recipe, press **Apply**. Recipes that are adjustment-layer based add their own layer. Each recipe adds named control effects on the layer, so you can tweak and keyframe them in Effect Controls. Applying again reuses them.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Original work only, built from built-in effects and expressions.

## License

MIT. See [LICENSE](LICENSE).
