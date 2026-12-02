# Tripo models for Snow Courier

Task for a Claude Code session running **on the owner's computer**, where Tripo is available (like the other games):
generate the vehicles and the rider with Tripo, put the `.glb` files in the repo and load them in the game.
(The cloud session that wrote the game has no Tripo; everything else is already in place.)

Start: `cd snow-courier && npm install`, branch `claude/wizardly-brahmagupta-wnjrdr`. `npm run dev`, open
`http://localhost:5173/?q=0`. `node e2e/riders.mjs` takes close-ups of the three machines and their riders
(needs the dev server), `node e2e/skins.mjs` all ten outfits.

## What to generate

Three machines (facing -Z, standing on the ground at the origin, 1 unit = 1 m) and one rider, in the game's friendly,
rounded, slightly cartoon style (see `e2e/out/riders/*.png` after running `e2e/riders.mjs` for what is there now):

| file | what | size (about) | budget |
| --- | --- | --- | --- |
| `scooter.glb` | a classic scooter, no rider, no delivery crate | 1.9 m long, 1.2 m high | ≤ 6 000 triangles |
| `moto.glb` | a knobbly dirt bike, no rider, no crate | 2.3 m long, 1.4 m high | ≤ 6 000 |
| `snowmobile.glb` | a snowmobile with skis and track, no rider, no crate | 3.3 m long, 1.2 m high | ≤ 6 000 |
| `rider.glb` | the courier sitting on a bike: puffer jacket, helmet, scarf, mittens, boots | 1.7 m high seated | ≤ 5 000 |

Ask Tripo for low-poly output (its `face_limit` / "low poly" setting) and texture; if wheels can be separate nodes
(`wheel_front`, `wheel_rear`) keep them separate so they can spin, otherwise leave them in the body (they will not
spin). Keep each file under ~600 KB (the game is one inlined HTML file).

## Where it goes in the code

* Put the files in `snow-courier/public/models/`, and embed them for the single-file build the way it is done for
  the other games (base64 in a module, or Vite's `?inline`): the production build must stay one `dist/index.html`
  that works offline (`node e2e/offline.mjs`).
* `src/render/models/rider.ts` builds the machines and the rider in code today (`scooter()`, `moto()`,
  `snowmobile()`, `riderGeometry()`, `createRider()`). Load the GLBs with `GLTFLoader`; when a file is there use
  it, otherwise keep the existing code as the fallback (so the game always works). `createRider()` must keep
  returning the same `Rider` object: `root`, `lean`, `body` (the rider: it tilts when ducking and reaching), `steer`,
  `frontWheel`, `rearWheel`, `scarf`, `sprayPoint`, `wheelR`, `spins`, `hip`.
* The ten outfits (`src/skins.ts`) differ in colour: bike, jacket, helmet, hat. A baked texture cannot be
  recoloured, so either make the models in neutral/white and tint them with the material colour, or accept
  one look per machine and keep the colours only for the parts that stay procedural (the hat, the crate).
  The delivery crate with the presents stays procedural (see `crate()` in `rider.ts`) and sits behind the rider.
* Materials: `mats.std` / `mats.car` in `src/render/materials.ts` (the glow channel there reads the vertex alpha; a
  GLB has no such alpha, so lights stay procedural or use an emissive material).

## Must still pass

`npx tsc --noEmit`, `npm test` (the geometry budget test in `tests/budget.test.ts` counts triangles per outfit:
update it for the new models, keep a limit), `node e2e/fx.mjs` (no WebGL errors, < 150 draw calls, < 380 000
triangles for the scene), `node e2e/playtest.mjs`. Commit and push to `claude/wizardly-brahmagupta-wnjrdr`.

Not worth doing: changing the simulation (`src/core`); it is deterministic and verified by replays.
