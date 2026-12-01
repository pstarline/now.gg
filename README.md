# Eyeball Chef

A little deli game played in landscape. Customers come to the counter and ask for food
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

## Roadmap

1. ✅ Game core playable in the browser (landscape shop, progression)
2. Polish: background music, more decor, self-hosted fonts for offline play, illustrated art assets
3. Wrap as iOS/Android apps with Capacitor (iOS built in the cloud, no Mac)
4. Ads (rewarded/interstitial) + privacy policy
5. TestFlight / Play internal testing → store release
