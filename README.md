# Eyeball Chef

A daily kitchen puzzle. Every day, every player gets the same order of 5 ingredients
and slices each one with a single straight line, trying to hit the exact weight ordered.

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
| `src/daily.ts` | Builds the day's order from the date (same for everyone, no server) |
| `src/ingredients.ts` | Ingredient shapes; each varies slightly per day |
| `src/geometry.ts` | Polygon area and cutting with a straight line |
| `src/cutter.ts` | The cutting board canvas: drag, slice, animate, weigh |
| `src/scoring.ts` | Grades (🟩🟨🟧🟥) and share text |
| `src/storage.ts` | Today's progress and streak stats on the device |
| `src/main.ts` | Screen flow: order ticket → cutting → results |

## Roadmap

1. ✅ Game core playable in the browser
2. Mobile polish: haptics, sounds, screen sizes, stats screen
3. Wrap as iOS/Android apps with Capacitor (iOS built in the cloud, no Mac)
4. Ads (rewarded/interstitial) + privacy policy
5. TestFlight / Play internal testing → store release
