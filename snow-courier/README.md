# Snow Courier

A portrait, one-thumb **3D endless runner** by Karagöz Studios (working title — rename in one place:
`index.html`, `src/i18n/en.ts`, `app/app.json`). You deliver Christmas presents by scooter through a snowy,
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
`?q=0..3` locks render quality (0 = best: bloom + colour grade, 1: grade only, 2-3: plain). In the console: `app.game`, `app.advance(seconds)`.

## Controls

| Gesture | Keyboard | Action |
| --- | --- | --- |
| swipe ← / → | ← → / A D | change lane — one lane per swipe; reverse without lifting to go back |
| swipe ↑ | ↑ / W / Space | jump |
| swipe ↓ | ↓ / S | duck (mid-air: fast-fall) |
| pause button | Esc / P | pause (also automatic when the app leaves the foreground) |

A swipe fires the instant the finger has travelled ~7 % of the screen, not on release, and a jump or duck
pressed up to 0.16 s before landing is buffered.

Changing lanes is a glide, not a snap: the rider eases out of one lane and into the next (a critically damped
spring, `CFG.player.laneRate`: half way in 0.13 s, settled in about a third of a second, no overshoot), a second
swipe in mid-glide carries the speed over, and the bike leans in proportion to its sideways speed. The glide is
part of the simulation (the hitbox moves with the picture), so changing it means bumping `SIM_VERSION` in
`core/replay.ts`: replays made by older rules are refused rather than played out wrongly.

## The game

* **The goal — deliveries.** A food stall stands at the kerb beside the **left or the right lane** (never the middle
  one; the generator puts it in the lane next to it, `shopRow` in `core/track.ts`), with the shopkeeper waiting in
  front of it and a glowing pad on the road. Ride past in that lane and the shopkeeper tosses the order into your
  crate. Carry it for ~11 s of riding: the customer waits at the kerb, and as you draw level you throw the
  parcel across to them (the throw is timed to land on the delivery, the rider leans towards them) — from any
  lane. The stretch of kerb with a shop or a customer is kept clear of parked cars, and the shot leans a little
  towards it so the hand-over stays in view. A delivery pays a score bonus that grows with every delivery
  (100 → 300); missing a shop just means waiting for the next one. The progress bar at the top shows the current
  leg (to the next shop, or to the customer) and the chip under the score names the order and the distance.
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
* **Garage**: gold from your runs buys eight outfits: scooter colourways, a reindeer, a crowned gold scooter,
  an off-road bike and two snowmobiles, with four hats. The gold wallet and outfits persist.
* **A journey with weather** (`core/world.ts`): by distance the day turns to dusk, night (moon, stars, windows
  that light up), dawn, with an **icy stretch** (steering is half as quick, the road turns glossy blue, rows are
  spaced wider) and a **blizzard** (heavy wind-blown snow, fog closes in). Both are announced on screen.
* **Moving obstacles**: kids on sleds slide across the road (jump them) and big snowballs roll down at you
  (dodge them). Later come **dogs** that dart across (from 600 m; low, jump them), **cars pulling out** of a side
  street (from 880 m; 4.4 m wide, they fill their lane and spill into the next, never into the free one) and
  **snowploughs** with their blade out in front (from 1 150 m; one lane, two later on). They always meet the rider at
  their nominal spot and a sideways mover comes to rest there, so the "one reachable free lane" guarantee of the
  track generator still holds.
* **Delivery tips**: beating the time budget of an order pays up to +50 % (bar under the order chip). Being late
  only loses the tip.
* **Daily missions and achievements** (`missions.ts`): three missions per day (same for everyone, one of each
  kind), sixteen lifetime achievements, gold paid when the run ends and listed on the game-over card.
* **Second chance and double gold**: after a crash you may watch a rewarded ad to ride on (once per run); after
  a run you may watch one to double its gold. See *Ads* below.
* **Special orders**: after a few hundred metres shops start handing out **fragile** orders (every jump or ramp
  launch costs one of three hearts; delivered with hearts left they pay a bonus), **hot** orders (60 % of the time,
  +50 % pay, only 60 % of it if they go cold) and **double** orders (one pick-up, two customers). The shop's light
  pillar changes colour and the chip under the score says which kind you carry.
* **The drone**: now and then a grumpy Santa-hat drone chases you, marks your lane with a shrinking red target and
  drops a bomb a second later. Step aside (or jump) in time; a hit only slows you down and breaks your combo, it
  never ends the run. Beating a whole chase pays points, gold and a gift box.
* **Mountain ramps**: a big blue ramp (from 900 m) launches you 9 m up with a long, empty flight and landing,
  room for every trick and a ring of coins on the way.
* **Four zones and a tunnel**: the scenery cycles village → downtown → **frozen lake** (ice huts, skaters, a lit rink)
  → **harbour** (container stacks, a crane, a ship) and every 2 400 m the road dives into a lit **mountain
  tunnel**; zone names pop up as you arrive.
* **Garage, three tabs**: outfits (now ten, two of them seasonal), **companions** (polar dog collects nearby coins,
  reindeer pays bigger tips and gives more time, penguin on a sled starts every run with a shield) and permanent
  **upgrades** (magnet, turbo, shield with up to three hits, gold purse) — five levels each.
* **Daily challenge**: everybody gets the same road for the day (seed from the date), with upgrades and companions
  switched off so it is fair. Three medals (600 / 1 500 / 3 000 m) pay once a day; an online board is ready (see
  *Online boards*).
* **Daily bonus and gift boxes**: a seven-day calendar greets returning players (50 → 500 gold and a gift box on
  day 7, a missed day starts again); gift boxes also come from beating a drone, finishing all three daily missions
  and the gold medal, and pay 80–420 gold with a rare jackpot.
* **Seasons** (`events.ts`): 1–25 December is a Christmas countdown with +15 % gold and a Santa outfit, 26 December
  to 6 January New Year with fireworks; the outfits can only be bought in season and stay yours afterwards.
* **Share**: the end card can replay the best nine seconds of the run from its log — the simulation is
  deterministic — and record them (video + game sound) to share; where recording is not available it shares a
  picture card instead.
* **Settings**: music, effects and vibration switches, graphics (auto / high / low / saver at 30 fps), reduce
  motion, a left-handed HUD, colour-blind help (hazard signs whose *shape* says go around, jump or duck), your
  player name and the language (see below).
* **Languages**: English, Türkçe, Deutsch, Español, Français, Português, Русский, Italiano — picked from the device
  language, changeable in the settings.
* **Snow that looks like snow** (`render/textures.ts` `snowMaps`, `materials.ts` `withSparkle`): the ground has drifts,
  wind ripples and a fine grain, blue in the hollows and bright on the crests, a normal map so the low sun rakes across
  it, and crystals that glint as the camera races over them (only where the sun reaches, dimmer at night); ploughed
  berms line the kerbs; the falling snow has big out-of-focus flakes, small crisp ones, flutter, and smears into
  streaks at speed; the rear wheel throws fine powder. The road itself carries **wheel ruts** pressed into every lane
  (they come and go, wobble sideways and have a ridge of pushed-aside snow beside them), the pavement is snowed
  under with a shovelled strip, the open ground rolls in real 3D drifts, and snow takes on a cool glow at grazing
  angles. Snowy **mountains** ring the horizon in two hazy layers that take the colours of the sky (pale by day, dark
  at night, lost in the blizzard), a few thousand flakes of every size fall through the air, wind sweeps loose snow
  low across the road, and the bike leaves a billowing cloud of powder. All of it is generated by code
  (`snowMaps`, `Sky`, `Snowfall`, `GroundDrift`), nothing is a downloaded texture; the flake counts follow the
  quality setting.
* **Realistic vehicles and trees** (`render/models/carloft.ts`, `vehicles.ts`): cars are no longer stacked boxes. Each
  body is a smooth *loft* of cross-sections along its silhouette (hood, windscreen, roof, boot), with real glass that
  mirrors the sky, door seams and handles, mirrors, grille, head and tail lights, number plates, alloy wheels with
  spokes, road salt on the sills and snow lying on the roof, hood and boot; the paint is a glossier material than
  the rest of the world. Sedans (some are taxis), SUVs with a spare wheel, vans and box trucks. The firs have a dozen
  drooping tiers of different greens with snow on every branch.
* **Marks in the snow** (`render/trail.ts`): the vehicle presses a groove into the snow with pushed-up edges that
  follows every lane change; a snowmobile leaves its two ski lines and a wide track. The line breaks while you are
  in the air, shows as dark wet lines on a plain road, white scratches on ice, and fades at night and in the
  tunnel. One mesh, one draw call.
* **Best runs**: a local top-ten board.
* **Guided first run**: the very first run is a harmless tutorial (lane, jump, duck, take an order, deliver);
  missed lessons are offered again and it can be skipped.
* **Music** (`audio/audio.ts`): three public-domain carols by place — Jingle Bells in the village, We Wish You a
  Merry Christmas downtown, Silent Night at night — with tempo following the speed, a busier arrangement on
  combos, and ducking on a crash.
* **Soundscape** (all synthesised, no audio files): the engine has three partials and revs up and thins out when
  the wheel is in the air; **snow crunches under the tyres** (a looped bed of tiny grains whose rate follows the
  speed; thin and hissing on ice); the wind swells with speed and **gusts in a blizzard** (two slow oscillators
  push its loudness and pitch about); downtown hums (traffic, a transformer); the harbour has water against the
  quay and, now and then, a **fog horn**; the frozen lake **sings** now and then; **tunnels echo** (a convolver
  with a generated impulse response, mixed in with the tunnel). Roadside voices come from their side as you
  approach: a dog's barks, the horn of the car pulling out, the snowplough's air horn and diesel rumble. The shop
  door has a latch and a two-strike bell, a thrown parcel has a whoosh and a soft thud in the snow. `AudioFx.level()`
  exposes the output level for tests.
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
    bot.ts     Autopilot used by tests and ?autoplay (it also dodges the drone)
    replay.ts  ReplayLog: seed + commands per step → the exact same run again (clips, server-side score check)
    progression.ts  upgrades and companions → the numbers the simulation reads
    world.ts   the day / night / ice / blizzard / tunnel cycle as pure functions of the distance
  render/    three.js scene
    geom.ts      GeoBuilder: merges hundreds of primitives into ONE vertex-coloured geometry,
                 bakes fake ambient occlusion, supports a per-vertex "glow" channel (lamps, bulbs)
    models/      rider, vehicles, props, buildings, street — all procedural
    environment.ts  endless street: ring of pre-built 40 m chunks, four scenery zones + the tunnel
    creatures.ts    the drone (marker, bomb) and the companion trotting beside the rider
    hazards.ts      colour-blind hazard signs (instanced, off unless switched on)
    traffic.ts      pooled obstacle meshes + all coins in one InstancedMesh
    atmosphere.ts   sky, fog, sun, stars and snow strength from the distance (day/night/blizzard)
    stops.ts        stalls, pick-up pads, light pillars and customers of the delivery loop
    powerups.ts     floating power-up pickups (the shield bubble / turbo flame / magnet arc live in player.ts)
    particles.ts    CPU particle pool (1 draw call) + GPU snowfall
    camera.ts, stage.ts, sky.ts, textures.ts (canvas-generated), materials.ts
    postfx.ts       the "camera": HDR picture, bloom, tone mapping + colour grade, vignette, grain, speed blur
  ui/        DOM HUD, menu, pause, game-over (no framework)
  audio/     Web Audio synth: engine, effects, "Jingle Bells" bell loop
  input/     swipe + keyboard
  platform/  native bridge (haptics, saved state), rewarded ads, safe localStorage
  missions.ts, tutorial.ts, leaderboard.ts, skins.ts   meta game: missions/achievements, guided run, best runs, outfits
  settings.ts, daily.ts, streak.ts, gifts.ts, events.ts   settings, daily challenge, bonus calendar, gift boxes, seasons
  i18n/      one file per language, typed against the English keys: a missing translation fails the build
server/      Supabase backend for the online boards: schema.sql + the submit-score edge function
  app.ts     wires everything, owns the frame loop, adaptive quality
app/         Expo (React Native) shell that hosts dist/index.html in a WebView
tests/       vitest: rules, autopilot sweep, geometry budgets
e2e/         Playwright: touch playtest, offline check, scene screenshots
```

Key decisions:

* **three.js + a WebView shell, not a native engine.** One codebase for iOS and Android, the whole game ships as
  a single 900 kB file (250 kB gzipped, all eight languages included) that needs no network, and it can be tested for real in a browser —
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
* **Houses and buildings (`render/models/buildings.ts`).** Walls are drawn with a real texture, not a flat colour: clapboard
  siding on the village houses, brickwork (a normal map gives the joints depth) on most downtown buildings, laid over
  box-mapped geometry (`GeoBuilder.uvScale`) with a second material, so a wall costs 12 triangles instead of 108. The
  grey texture is tinted by each building's own colour. On top of it: a stone foundation, corner boards, a shingled roof
  with the snow lying back from the eaves, a dormer, a chimney with a curl of smoke, a door with panels and a transom
  under a canopy, a shovelled path, louvred shutters, sash windows (frame, glazing bars, sill, stone lintel, curtains in
  the lit ones); downtown: pilasters, a belt course at every floor, balconies, shopfronts with glazing bars and a lit
  sign, a cornice with dentils, rooftop units. `node e2e/buildings.mjs` takes close-ups.
* **Obstacles (`render/models/props.ts`).** Built like the real things: the arch you duck under is a **height-limit
  gantry** (steel posts on concrete footings with hazard bands and "maximum height" signs, a girder with snow on it,
  a yellow-and-black bar hanging on chains, amber lamps); the barrier is a road-works **barricade** (white boards with
  diagonal reflective stripes clipped to the board, A-frame legs, sandbags, amber lamps); the ramp is a steel frame
  under a deck plate with edge rails and anti-slip ridges; the snowman is hand-packed (lumpy balls, coal, twig
  arms, a knitted scarf, a felt hat). `node e2e/obstacles.mjs` takes close-ups.
* **The machines and the rider (`render/models/rider.ts`, `bikeloft.ts`).** Like the cars, the scooter, the dirt bike
  and the snowmobile are smooth lofted shells (leg shield and engine cover in one piece, tank and seat, a hull with a
  curved windscreen, skis with curled noses) with real mudguards, profiled tyres on rims with spokes, glossy paint
  and a slatted, strapped delivery crate. The rider has a quilted puffer jacket lofted from the waist up, a helmet
  with a stripe, neck guard and ear pads, padded sleeves with fur cuffs, mittens and cuffed boots, and a knitted scarf
  wound round the neck whose two tails are simulated in the player view (`PlayerView.updateScarf`): the air flows back
  past the rider, gravity pulls down, so they lie back and droop by atan(g / wind) at speed and hang when the bike
  stands; a travelling wave flutters them, a lane change swings them, a jump drops them and a fall lifts them. Every outfit stays
  under 9 500 triangles (tests/budget.test.ts).
* **The camera (`render/postfx.ts`).** The scene is drawn in high dynamic range into a packed 11/11/10-bit float
  buffer with 4× MSAA, and one last pass finishes it like a film camera does: bloom (a 5-level down/up chain at
  half resolution and below, so lamps, bulbs, tail lights and snow glints glow; sunlit snow stays below the
  threshold), tone mapping, an S-curve, cool shadows and warm highlights, a little extra saturation, unsharp
  masking, slight colour fringing in the corners, a vignette, fine grain (it also hides banding in the sky) and a
  radial blur that grows with speed (off with *reduce motion*). Glowing vertex-colour parts are driven past white
  (`glowUniform`) only while the camera is on. It is a rung of the quality ladder (below).

## Performance

* Budgets are enforced by `tests/budget.test.ts` (triangles per street side / car / rider) and by the e2e
  playtest (< 150 draw calls, < 380 k triangles including the shadow pass).
* `App` watches frame time during play and steps down a quality ladder — when frames are slow (it never steps back
  up, so it cannot flip-flop). Pixel ratio is capped at 2.

  | rung | render scale | sun shadow | picture                                                    |
  |------|--------------|------------|------------------------------------------------------------|
  | 0    | 1            | 2048²      | HDR + 4× MSAA, bloom, grade, sharpen, fringing, grain, blur |
  | 1    | 0.85         | 1024²      | HDR + 2× MSAA, grade, vignette, grain                      |
  | 2    | 0.72         | off        | straight to the screen                                     |
  | 3    | 0.6          | off        | straight to the screen                                     |

  Settings → quality: *High* pins rung 0, *Low* and *Battery saver* pin rung 2. A device that cannot render into
  a float texture (no `EXT_color_buffer_float`) skips the camera and draws straight to the screen. The draw-call
  and triangle numbers the tests watch are those of the scene pass (`stage.drawCalls`), not of the full-screen passes.
* Geometry is pre-built during the loading bar and shaders are compiled before the first frame.
* Found a slow device? Lower `QUALITY[0].scale` in `app.ts`, drop `AHEAD` in `environment.ts`, or reduce
  `SIDE_VARIANTS`.

## Testing

```bash
npm test         # 148 unit tests: control feel, collisions, ramps, the order loop (pick-up, carry, deliver,
                 # rewards, tips), power-ups, combo, near misses, tricks, the day/night/ice cycle, moving
                 # obstacles, missions and the tutorial, special orders, the drone, upgrades and companions, the mountain ramp,
                 # exact replays (second chances included) and hostile ones, seasons, saves, translations, determinism,
                 # geometry budgets, regressions found in review, and an autopilot
                 # that must survive 24 seeds × 180 s (and 30 fps) of generated track and deliver orders
npm run e2e      # real touch events through CDP: tap PLAY, swipe lanes/jump/duck, jump a barrier, duck an
                 # arch, ramp over a car, take and deliver an order, pick up a shield, ramp trick, buy an outfit, the guided first run, crash,
                 # second chance via a test ad, double gold, leaderboard, game-over, retry, pause/resume, 90 s autopilot,
                 # console-error and performance-budget assertions
node e2e/features.mjs # settings, special orders, drone, daily challenge, upgrades, companions, gifts, seasons,
                      # zones and the mountain ramp, through the real UI (the clock is faked for the seasons)
node e2e/clip.mjs     # records a highlight clip of a run in the browser, shares it, checks the replay is exact
node e2e/zones.mjs, e2e/creatures.mjs, e2e/ui3.mjs   # screenshots of the new zones, creatures and screens
node e2e/handover.mjs # the shopkeeper's hand-over and the throw to the customer, frame by frame, on both sides
node e2e/buildings.mjs # close-ups of the village houses and the downtown buildings, by day
node e2e/obstacles.mjs # close-ups of the gantry, the barricade, the ramp and the snowman
node e2e/riders.mjs   # close-ups of the three machines and their riders from the quarter, side and behind
node e2e/fx.mjs       # the post-processing camera on every rung of the ladder: WebGL errors, budgets, side-by-side PNGs
node e2e/scenes.mjs   # hand-built situations → PNGs in e2e/out/scenes for visual review
node e2e/audio.mjs    # runs every sound effect and all three carols in a real audio context
node e2e/soundscape.mjs # measures the output level of the snow, town, harbour, tunnel echo and roadside voices
node e2e/privacy.mjs  # the ad privacy-options row in Settings, as the native app would switch it on
node e2e/offline.mjs  # loads dist/index.html from file:// and proves it makes no network requests
```

The e2e scripts use software WebGL (SwiftShader) so they run on CI machines and in sandboxes. Set
`CHROMIUM_PATH` to use a specific browser.

## Shipping to iOS / Android

```bash
cd snow-courier
npm run build && node scripts/embed-for-app.mjs      # dist/index.html → app/assets/game.html (a bundled asset)
cd app && npm ci
npx expo start                                       # Expo Go / dev client on a device
npx eas build --platform all --profile preview       # store builds (bundle id com.karagozstudios.snowcourier)
```

The shell (`app/src/App.tsx`) is deliberately thin: full-screen `react-native-webview` loading the game from disk
(`app/assets/game.html`, ~50 MB, an Expo asset: never passed as a string), native haptics, keep-awake, auto-pause on background and Android back, and AsyncStorage as the
copy of record for the player profile (injected before the page starts). It is checked on CI by bundling for
both platforms; see "Known limits" below.

## Ads, privacy and the leaderboard

* **Rewarded ads** go through `platform/ads.ts`. In the native app the shell shows a real rewarded video with
  `react-native-google-mobile-ads`; in a browser (and in the shared demo page) a clearly labelled **test ad**
  plays on screen instead (4 s, `?adms=` to change). The shell uses **Google's test ad units and sample app
  ids** until you set `EXPO_PUBLIC_ADMOB_REWARDED_ID` and replace the app ids in `app/app.json`.
* **Consent**: at start the shell runs Google's consent step (`AdsConsent.gatherConsent()`); where a form is required (EEA /
  UK, once you have created a message in AdMob → *Privacy & messaging*) it is shown, **without consent no ad is requested**
  and the game simply plays without ads. Where the framework asks for it, Settings shows an *Ad privacy options* row that
  re-opens the form (`e2e/privacy.mjs`). Not verified on a device or against a live AdMob account.
* Before real ads go live you still need: your own AdMob app and ad unit, the consent message in AdMob, a decision on the
  iOS tracking prompt (the shell requests non-personalised ads only) and a privacy policy that mentions ads
  (`snow-courier-privacy.html` at the repository root is a draft). See `release/GUIDE_TR.md`.
* The **on-device board** keeps the top ten. The **online boards** (daily challenge and all-time endless) need a
  backend you set up — see below. The game also tells the shell about every finished run (`leaderboard` message),
  which is the hook if you would rather use Game Center / Play Games.

## Release preparation (`release/`)

* `release/GUIDE_TR.md` — the step-by-step guide (accounts, AdMob, Supabase, builds, what is untested), in Turkish.
* `release/store-listing.json` → `npm run store:text` checks the App Store / Google Play limits and writes
  `release/STORE_LISTING.md` (8 languages; `tests/store.test.ts` keeps it valid).
* `npm run store:shots` renders store screenshots from the real game (iPhone 6.9" and 6.5", Android phone, Google Play
  feature graphic) into `release/screenshots/` (git-ignored).
* `release/PRIVACY_FORMS.md` — draft answers for Apple's privacy label, Google's Data safety form and the age ratings.
* `snow-courier-privacy.html` and `snow-courier-support.html` at the repository root, next to the Golden Town pages.

## Online boards

`server/` holds a small Supabase backend: `schema.sql` (one table nobody can read or write directly, plus a
public read-only view), and the `submit-score` edge function. Because the simulation is deterministic, the game
sends the **replay** (seed + commands) with the score, and the function re-plays it with the game's own code
(bundled by `npm run server:build` into `server/functions/_shared/verify.js`) and stores the score only if it
matches — a tampered score is rejected (`tests/special.test.ts` proves it). Set it up, then build the game with
`VITE_BOARD_URL=https://<project>.supabase.co VITE_BOARD_KEY=<anon key>`; without those the boards are simply off
and the game says so. See `server/README.md`. Not done for you: creating the Supabase project, deploying the
function and rate limiting; a replay can still be played by a bot (it verifies the score, not that a human played),
and a privacy policy must mention the player name and the replay that are sent.

## Known limits (honest list)

* The native shell has been type-checked and bundled for iOS and Android with Hermes, but **has not been run
  on a physical device or simulator** in this environment. Frame rate on real hardware is untested: the
  budgets and the adaptive ladder are there to protect it, not proof of it.
* Sound is synthesised and its layers are measured in a real audio context (level meter), but nobody has listened
  to the mix yet: the balance between engine, snow, wind and music is a first guess.
* The store texts (`release/`), privacy and support pages are drafts: the six languages other than English and Turkish
  were written by the AI model and nobody has read them. The icon is a render of the game itself. Nothing has been
  submitted to either store.
* The online boards, the clip recording and the share sheet have been **exercised in a desktop browser only**
  (the edge function is plain Deno/Supabase code that has not been deployed); MediaRecorder / `canvas.captureStream`
  support varies on phones, which is why there is a picture-card fallback. The shell's `shareFile` handler is
  type-checked and bundled, not run on a device.
* Translations were written by the model, not by native speakers: expect to want a review, especially of the
  shorter button labels.
* Not in this prototype: in-app purchases, rate limiting on the online boards, an opt-in before a score is sent online.

## Credits

All 3D models, textures, sounds and UI are generated by code in this repository. The bell melody is
"Jingle Bells" (1857, public domain).
