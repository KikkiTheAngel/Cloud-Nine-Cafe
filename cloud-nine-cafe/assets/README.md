# 2D Hand-Drawn Art Assets (`./assets/`)

Drop your finished 2D hand-drawn PNG sprites into this folder. Players do not have access to file uploaders or asset menus; only sprites committed to this repository are loaded.

## How to Enable Your Sprites
1. Save each drawing as a **transparent PNG** using the exact lowercase filename listed in `js/config.js` (`MASTER_ART_MANIFEST`).
2. Open `js/config.js` and set `autoLoadFromAssetsFolder: true` inside `MASTER_CONFIG`.
3. Any sprite not yet added falls back automatically to the built-in 2D storybook vector art.
