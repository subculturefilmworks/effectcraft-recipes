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

## Install the panel (no terminal)

1. Download `RecipeManager.jsx` from the [latest release](https://github.com/subculturefilmworks/effectcraft-recipes/releases) (or from `dist/` in this repo).
2. In EffectCraft, run the **Install ScriptUI Panel** command and pick the file.
3. Open the panel. The recipes that were current when the panel was built are already inside it, so it works offline.

## Getting newer recipes

Recipes ship in a **signed bundle**. The panel only accepts a bundle that verifies against the author's public key, and only if its version is higher than the one in use.

- **Update** fetches the latest bundle and checks it. It checks on startup too, which you can turn off. EffectCraft scripts cannot make HTTPS requests, so this uses plain HTTP through a public relay for this repo's files. The signature is what makes that safe: a bundle that was changed in transit is rejected.
- **Import...** loads a `recipes-bundle.json` you downloaded from the releases page. Use it if Update is unavailable.
- **Open** shows the releases link (and tries to open it in your browser).

**Update needs** EffectCraft's Preferences > Scripting & Expressions > **Allow Scripts to Write Files and Access Network** turned on. Import does not.

The panel code itself never updates by itself. When `RecipeManager.jsx` changes, reinstall it by hand, so a published bundle can only ever change recipe data.

## Use a recipe

Select layers, pick a recipe, press **Apply**. Recipes that are adjustment-layer based add their own layer. Each recipe adds named control effects on the layer, so you can tweak and keyframe them in Effect Controls. Applying again reuses them.

## For maintainers: publishing

Signing happens on your own machine, so no secret lives in GitHub.

```
npm run keygen     # once: private key goes to ~/.effectcraft-recipes (back it up), public key to keys/public.key
npm run release    # validate, sign dist/recipes-bundle.json, rebuild dist/RecipeManager.jsx
npm run verify     # optional: re-check the signed bundle
git add -A && git commit -m "Release" && git push
```

Pushing updates the bundle that **Update** downloads (the relay can lag by about a minute). Attach `dist/recipes-bundle.json` and `dist/RecipeManager.jsx` to a GitHub release for people who use Import or a fresh install.

Never replace the signing key casually: panels trust the public key they were built with, so a new key means everyone must reinstall the panel. Do not commit the private key.

The signature check uses [TweetNaCl](https://tweetnacl.js.org) (public domain), vendored in `vendor/`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Original work only, built from built-in effects and expressions.

## License

MIT. See [LICENSE](LICENSE).
