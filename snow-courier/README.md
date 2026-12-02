# Snow Courier

A portrait, one-thumb **3D endless runner** by Karagöz Studios (working title — rename in one place:
`index.html`, `src/i18n.ts`, `app/app.json`). You deliver Christmas presents by scooter through a snowy,
decorated town: three lanes, swipe to dodge, jump over barriers, duck under festive arches, launch off
ramps, grab gold.

> **Türkçe özet:** Dikey ekran, tek parmakla oynanan 3D sonsuz koşu oyunu. Sağa/sola kaydır: şerit değiştir ·
> yukarı kaydır: zıpla · aşağı kaydır: eğil. Trafik, bariyer, kardan adam, rampa, yaya geçidi ve altınlar sonsuza
> kadar üretilir; hız zamanla artar. Tüm grafik, ses ve müzik kodla üretilir (harici dosya yok). Tek dosyalık
> `dist/index.html` çıktısı Expo/WebView kabuğuyla iOS ve Android'e gider.

## Run it

```bash
cd snow-courier
npm ci
npm run dev          # http://localhost:5173  (open it on your phone via the Network URL)
npm run verify       # typecheck + unit tests + production build
npm run e2e          # touch playtest in headless Chromium (needs `npm run dev` or pass a preview URL)
```

URL switches (handy for QA): `?play` starts a run immediately · `?autoplay` lets the built-in autopilot drive ·
`?q=0..3` locks render quality (0 = best). In the console: `app.game`, `app.advance(seconds)`.

## Controls

| Gesture | Keyboard | Action |
| --- | --- | --- |
| swipe ← / → | ← → / A D | change lane — one lane per swipe; reverse without lifting to go back |
| swipe ↑ | ↑ / W / Space | jump |
| swipe ↓ | ↓ / S | duck (mid-air: fast-fall) |
| pause button | Esc / P | pause (also automatic when the app leaves the foreground) |

A swipe fires the instant the finger has travelled ~7 % of the screen, not on release, and a jump or duck
pressed up to 0.16 s before landing is buffered.

## The game

* **The goal — deliveries.** Colourful market stalls stand along the road (a light pillar and a glowing pad mark
  the lane to ride through). Take the order from the stall, carry it for ~11 s of riding, and the customer waving
  on the pavement takes it from you as you ride past — in any lane. A delivery pays a score bonus that grows
  with every delivery (100 → 300); missing a shop just means waiting for the next one. The progress bar at the
  top shows the current leg (to the next shop, or to the customer) and the chip under the score names the order
  and the distance.
* **Speed** eases from 17 m/s towards 40 m/s (`core/speed.ts`).
* **Power-ups** float in the safe lane every ~15 s of riding: **magnet** (9 s, coins fly to you), **shield**
  (survives one crash, then 1.2 s of invulnerability) and **turbo** (5 s, +30 % speed, invulnerable, smashes
  whatever is in the way). Smashed obstacles are knocked away and pay points.
* **Combo**: coins, near misses, smashes, tricks and deliveries feed a combo whose multiplier (×1–×5) scales the
  points of everything after it. It holds for a moment after each gain and then drains, so only steady,
  risky play keeps it high (a perfect coin-collecting autopilot sits around ×1–×3).
* **Close calls**: squeezing past a car within ~0.5 m, or skimming over the top of one, pays a bonus.
* **Ramp tricks**: after a ramp launch a sideways swipe is a barrel roll instead of a lane change; each landed
  roll pays points (up to four per flight).
* **Garage**: gold from your runs buys rider outfits (5 colourways). The gold wallet and outfits persist.
* **Obstacles**: sedans, SUVs, vans, trucks (solid, dodge them) · road barriers and snowmen (jump) ·
  Christmas arches (duck) · pedestrians on crosswalks · **ramps** that launch you over the cars behind them.
* **Gold coins** trace jump arcs, ramp flights and lane changes, so following the coins is usually the safe line.
* **Score** = metres + 10 × gold + delivery bonuses. Best score and settings persist.
* **Fair by construction**: the generator always leaves one reachable free lane, spaces rows by reaction time
  (1.15 s → 0.75 s as difficulty rises) and sizes ramp flights to the car rows behind them. A unit test proves
  it with an autopilot over many seeds (see *Testing*).

## Architecture

```
src/
  core/      Pure game rules — no DOM, no three.js. Deterministic, unit-tested.
    config.ts  every tunable (lane width, speeds, gravity, spawn distances…)
    game.ts    Game: player physics, ramps, collisions, coins, events, state machine
    track.ts   TrackGenerator: endless obstacle "rows" built from patterns, difficulty ramp,
               and the calm shop rows of the delivery loop
    bot.ts     Autopilot used by tests and ?autoplay
  render/    three.js scene
    geom.ts      GeoBuilder: merges hundreds of primitives into ONE vertex-coloured geometry,
                 bakes fake ambient occlusion, supports a per-vertex "glow" channel (lamps, bulbs)
    models/      rider, vehicles, props, buildings, street — all procedural
    environment.ts  endless street: ring of pre-built 40 m chunks, village ⇄ downtown zones
    traffic.ts      pooled obstacle meshes + all coins in one InstancedMesh
    stops.ts        stalls, pick-up pads, light pillars and customers of the delivery loop
    powerups.ts     floating power-up pickups (the shield bubble / turbo flame / magnet arc live in player.ts)
    particles.ts    CPU particle pool (1 draw call) + GPU snowfall
    camera.ts, stage.ts, sky.ts, textures.ts (canvas-generated), materials.ts
  ui/        DOM HUD, menu, pause, game-over (no framework)
  audio/     Web Audio synth: engine, effects, "Jingle Bells" bell loop
  input/     swipe + keyboard
  platform/  native bridge (haptics, saved state) and safe localStorage
  app.ts     wires everything, owns the frame loop, adaptive quality
app/         Expo (React Native) shell that hosts dist/index.html in a WebView
tests/       vitest: rules, autopilot sweep, geometry budgets
e2e/         Playwright: touch playtest, offline check, scene screenshots
```

Key decisions:

* **three.js + a WebView shell, not a native engine.** One codebase for iOS and Android, the whole game ships as
  a single 680 kB file (183 kB gzipped) that needs no network, and it can be tested for real in a browser —
  every frame of this project was inspected through screenshots. The studio's Expo/Codemagic pipeline from
  Golden Town applies unchanged.
* **Floating origin.** The rider stays at z = 0 and the world scrolls past, so float precision never degrades
  however far you run.
* **Draw-call discipline.** ~85 draw calls per frame: every chunk side is one merged mesh, a car is one mesh,
  coins are instanced, particles are one `Points`. Lit and glowing parts share a draw call through the
  vertex-alpha glow channel (`materials.ts`).
* **Look.** Toy-like rounded geometry, baked AO, image-based ambient light from a hand-made gradient dome, a
  single soft sun shadow that follows the rider, fake building shadows as alpha decals, matching sky/fog, wide
  portrait lens with a speed FOV-kick (the reference shots' low chase camera).

## Performance

* Budgets are enforced by `tests/budget.test.ts` (triangles per street side / car / rider) and by the e2e
  playtest (< 150 draw calls, < 380 k triangles including the shadow pass).
* `App` watches frame time during play and steps down a quality ladder — render scale 1 → 0.85 → 0.72 (shadows
  off) → 0.6 — when frames are slow (it never steps back up, so it cannot flip-flop). Pixel ratio is capped at 2.
* Geometry is pre-built during the loading bar and shaders are compiled before the first frame.
* Found a slow device? Lower `QUALITY[0].scale` in `app.ts`, drop `AHEAD` in `environment.ts`, or reduce
  `SIDE_VARIANTS`.

## Testing

```bash
npm test         # 55 unit tests: control feel, collisions, ramps, the order loop (pick-up, carry, deliver,
                 # rewards), power-ups, combo, near misses, tricks, determinism, geometry budgets, regressions found in review, and an autopilot
                 # that must survive 24 seeds × 180 s (and 30 fps) of generated track and deliver orders
npm run e2e      # real touch events through CDP: tap PLAY, swipe lanes/jump/duck, jump a barrier, duck an
                 # arch, ramp over a car, take and deliver an order, pick up a shield, ramp trick, buy an outfit, crash, game-over, retry, pause/resume, 90 s autopilot,
                 # console-error and performance-budget assertions
node e2e/scenes.mjs   # hand-built situations → PNGs in e2e/out/scenes for visual review
node e2e/offline.mjs  # loads dist/index.html from file:// and proves it makes no network requests
```

The e2e scripts use software WebGL (SwiftShader) so they run on CI machines and in sandboxes. Set
`CHROMIUM_PATH` to use a specific browser.

## Shipping to iOS / Android

```bash
cd snow-courier
npm run build && node scripts/embed-for-app.mjs      # dist/index.html → app/src/gameHtml.ts
cd app && npm ci
npx expo start                                       # Expo Go / dev client on a device
npx eas build --platform all --profile preview       # store builds (bundle id com.karagozstudios.snowcourier)
```

The shell (`app/src/App.tsx`) is deliberately thin: full-screen `react-native-webview` loading the embedded
HTML, native haptics, keep-awake, auto-pause on background and Android back, and AsyncStorage as the
copy of record for the player profile (injected before the page starts). It is checked on CI by bundling for
both platforms; see "Known limits" below.

## Known limits (honest list)

* The native shell has been type-checked and bundled for iOS and Android with Hermes, but **has not been run
  on a physical device or simulator** in this environment. Frame rate on real hardware is untested: the
  budgets and the adaptive ladder are there to protect it, not proof of it.
* Sound is synthesised and verified to run without errors, but nobody has listened to the mix yet.
* Bundle id, icon and store texts are placeholders. The icon is a render of the game itself.
* Not in this prototype (by design, but the code is shaped for them): power-ups, longer missions or timed
  orders, bike skins, leaderboards, ads/IAP, more zones.

## Credits

All 3D models, textures, sounds and UI are generated by code in this repository. The bell melody is
"Jingle Bells" (1857, public domain).
