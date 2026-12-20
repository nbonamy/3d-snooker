# Snooker

[Play a frame](https://www.bonamy.fr/3d-games/snooker/) with a friend on the same device. The game runs in a WebGL 2 browser.

Click the cloth to aim. Shift-drag or use the arrow keys to make fine adjustments. Drag the spot on the white to set spin, choose power, then press Space or **Shoot**. Press C to switch between table, cue and overhead views. Drag the white inside the D before the break or after an in-off.

Pot a red, then a colour. Colours return to their spots until the final clearance from yellow through black. The game infers the chosen colour from first contact. Scoring covers fouls, multiple reds, re-spotting and tied frames. Free balls, referee decisions on misses and replay requests are outside these local rules.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

The [shared engine](https://github.com/nbonamy/3d) is pinned in the lockfile. See [AGENTS.md](AGENTS.md) to use a sibling engine checkout.

## Checks

```sh
npm test
npm run build
npm run preview
```

In another terminal, run `npx playwright install chromium --only-shell`, then `npm run smoke`. Set `SITE` to test another URL. The browser test plays a scoring break and saves views in `.check/`.

## Physics references

- [WPBSA rules](https://www.wpbsa.com/rules/) for table and ball dimensions, spots and play. Rounded pocket jaws use the same paths for rendering and collisions. The openings approximate tournament templates.
- [Mathavan, Jackson and Parkin on cushion impacts](https://drdavepoolinfo.com/physics_articles/Mathavan_IMechE_2010.pdf) for cloth friction and spin-dependent rebounds. The simulation uses a raised cushion nose and effective restitution with speed-dependent losses.
- [Mathavan and colleagues on frictional collisions](https://drdavepoolinfo.com/physics_articles/Mathavan_Sports_2014.pdf) for ball contact friction, restitution, side-spin decay and five measured test shots in Tables 1 and 2.
- [Dr. Dave’s physical properties](https://drdavepoolinfo.com/faq/physics/physical-properties/) for typical playing ranges. Cloth speed varies in practice.

The model keeps ball centres on the bed until pocket capture. It simulates angular motion, sliding, rolling, throw and cushion kicks. Elevated strokes, jumps, swerve and elastic deformation of pocket jaws are outside this model.
