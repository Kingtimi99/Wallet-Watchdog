# Link preview card

The source of `src/app/opengraph-image.png` (1200 x 630). Its figures are the "Meme-coin wallet" example as the app shows it (`/?sample=meme`), and `line.json` is the app's own 90-day value line for that wallet.

To redraw: copy `inter.woff2` and `mono.woff2` (the Latin files in `.next/static/media` after a build) and `src/app/icon.svg` as `logo.svg` into this folder, then run `node shot.mjs ../../../src/app/opengraph-image.png`.
