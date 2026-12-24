# Contributing

Thanks for adding a recipe. A few rules keep this repo safe to reuse.

## What belongs here

- Recipes built from **built-in effects and expressions**, with controls. No custom effect code.
- Original work. Describe a look by what it does and build it yourself.

## What does not

- Presets, parameter sets, expression packs or code copied from another product or a paid pack.
- Another vendor's trademarks in a recipe's name or description. Name recipes by behavior ("Handheld Shake"), not by someone else's product.
- Anything from a client project: footage, names, file paths.

If a recipe was inspired by a technique, say so in `sources`. If it came from a public paper, a tutorial or physics, name it. If it is your own, say that.

## Adding a recipe

1. Create `recipes/<id>/recipe.json`. The folder name must equal `id`. See `recipes/handheld-shake` and `schema/recipe.schema.json`.
2. Express amounts as `{{basis}} * {{control}} / 100` and frequencies in hertz so the recipe scales across frame sizes and rates.
3. Run `npm run validate`. It must pass with no errors.
4. Apply it in EffectCraft at three sizes and rates (for example 1920x1080 at 30, 3840x2160 at 24, 1080x1920 at 60) and list the runs in `tested`.
5. Open a pull request. A maintainer reviews every recipe before it merges, because recipes reach everyone who uses the panel once a maintainer signs and releases them. You do not sign anything yourself.

## About expressions

Expressions run inside users' projects. The validator limits their length and characters and blocks words that reach outside the expression, but review is the real protection. Keep them short and readable.

## License

By contributing you agree your contribution is licensed under the MIT License.
