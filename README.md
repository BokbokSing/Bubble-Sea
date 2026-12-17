# Bubble Sea · 泡泡海

[Play in the browser](https://bokboksing.github.io/XuWeiqing.github.io/apps/sea/index.html) · [Explore the 3D portfolio](https://bokboksing.github.io/XuWeiqing.github.io/) · [Bubble Typewriter](https://github.com/BokbokSing/Bubble-Typewriter)

Blow a pixel butterfly into the sea, catch it in a jar, then take it off the screen by turning it into a fuse bead pattern. Each design comes in three sizes, so the length of a breath changes the pattern you can make.

<p align="center">
  <img src="docs/start.png" width="36%" alt="A pixel bubble wand and bottle with a jellyfish and butterflies drifting above them">
  <img src="docs/collection.png" width="36%" alt="A captured butterfly in a jar with the option to save its bead pattern">
</p>

## Try it

The interface is in Chinese. Drag the wand into the bottle, then hold the handle and release to blow a bubble. A longer hold makes a larger bubble. You can also enable the microphone and blow. The browser measures changes in sound level locally.

Tap a bubble to pop it. To keep one, choose **捕捉泡泡** first. Open its jar in **泡泡收藏架** and choose **保存图纸** to download a PNG grid with bead colors and counts.

## From a floating sprite to a physical pattern

The same butterfly can look large on one screen and small on another. The pattern uses the sprite's original pixel grid, so the bead count stays the same. The exporter checks colors against a fixed palette and flags unconfirmed colors before printing.

- [Game rules](src/game/rules.ts) and [microphone input](src/game/microphone.ts) determine when to release a bubble and which size to use.
- [Animation](src/game/burst.ts) controls the particles when a bubble pops.
- [Pattern conversion](src/export/pattern.ts) and [chart rendering](src/export/chart.ts) turn the artwork into a printable grid.

The web demo uses [local simulations](src/web/mock.ts) for sign-in, credits and custom generation. It requires no API keys or payments.

## Run locally

Use Node.js 22.13 or newer. The project uses React, TypeScript and Vite.

```sh
npm ci
npm run dev
```

Open [localhost:4173](http://localhost:4173/). Stop the development server before running the browser tests so Playwright can use that port.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The web build is in `dist/`. The optional `npm run build:xhs` command builds the Xiaohongshu mini tool in `dist/sea-xhs/`. Host-specific functions such as saving to a photo album use simulated clients in the browser tests.

See [artwork credits](src/attribution.ts) and [font licenses](public/fonts/).
