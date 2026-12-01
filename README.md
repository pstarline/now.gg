# Eyeball Chef

A little deli game for phones, in landscape or portrait. Customers come to the counter and ask for food
by weight; you pick the ingredient from the pantry, slice it with one knife stroke, and put
a piece on the scale. Earn money and tips, then spend them on new ingredients and upgrades.

## Develop

```bash
npm install
npm run dev        # play in the browser at http://localhost:5173
npm test           # unit tests (geometry, daily order, scoring)
npm run build      # type-check + production build into dist/
```

## How it works

| File | What it does |
|---|---|
| `src/game.ts` | Save state, days, customers per day, prices, tips, satisfaction, upgrades |
| `src/order.ts` | One order: ingredient, whole weight, wanted weight |
| `src/customer.ts` | Illustrated SVG customers and their lines |
| `src/scene.ts` | The shop interior seen across the counter |
| `src/ingredients.ts` | 30 ingredient shapes; each varies per order |
| `src/geometry.ts` | Polygon area and cutting along the dragged stroke |
| `src/cutter.ts` | Cutting board + kitchen scale canvas: cut, choose a piece, weigh |
| `src/render.ts` | Outlined, shaded drawing of food; pantry thumbnails |
| `src/sound.ts` | Sound effects synthesized with Web Audio (no audio files) |
| `src/storage.ts` | Saves the shop on the device |
| `src/main.ts` | Screen flow: counter → kitchen → serve → closing → upgrades |

## Deploy (free, Cloudflare Pages)

The game is a static site with a PWA manifest and an offline service worker.

| Setting | Value |
|---|---|
| Framework preset | None (or Vite) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | from `.nvmrc` (22) |

On a phone, open the deployed URL and use "Add to Home Screen" to install it like an app.

## Balance

`npm run balance` simulates four skill levels running the shop for up to five weeks and prints
weekly mood, how many shops survive each review, and when everything is bought. Current curve:

| Still open after week | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Beginner (~7% cut error) | 48% | 18% | 0% | 0% | 0% |
| Average (~3.5%) | 100% | 97% | 52% | 10% | 0% |
| Good (~2.2%) | 100% | 100% | 78% | 37% | 12% |
| Expert (~1.3%) | 100% | 100% | 98% | 95% | 72% |

Patience runs in real time, so the simulation approximates walk-outs per skill level.

## Roadmap

1. ✅ Game core playable in the browser (landscape shop, progression)
2. Polish: background music, more decor, self-hosted fonts for offline play, illustrated art assets
3. Wrap as iOS/Android apps with Capacitor (iOS built in the cloud, no Mac)
4. Ads (rewarded/interstitial) + privacy policy
5. TestFlight / Play internal testing → store release
