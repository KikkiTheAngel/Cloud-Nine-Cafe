# 2D Hand-Drawn Art Assets (`./assets/`)

Drop your finished 2D hand-drawn PNG sprites into this folder. Players do not have access to file uploaders or asset menus; only sprites committed to this repository are loaded.

## How to Enable Your Sprites
1. Save each drawing as a **transparent PNG** using the exact lowercase filename listed below.
2. Open `js/config.js` and either:
   - Set `autoLoadFromAssetsFolder: true` inside `MASTER_CONFIG` (automatically loads any matching `./assets/<key>.png` you add), **or**
   - Set `src: './assets/<filename>.png'` on individual entries in `MASTER_ART_MANIFEST`.
3. Any sprite not yet added falls back automatically to the built-in 2D storybook vector art.
