# The Lost Expedition: design

A short expedition through a jungle ruin, with a time trial on the same course. You are **Iko**, the Explorer: a relic runner with
a long braid and a battered pack. A macaw flies ahead and shows the way. Get up the Old Giant, across the gorge, through the
drowned causeway, and take the Sun Idol. Then leave in a hurry.

## Ideas considered

| Idea | Why it lost / won |
|---|---|
| Open jungle sandbox with free climbing | Fluent parkour needs authored spacing. An empty sandbox makes good movement feel pointless. |
| Endless runner, three lanes | Arcade, but takes away the climbing and the freedom to choose a line. |
| Puzzle tomb, Tomb Raider 1 style | Slow by nature; fights "fluent". |
| **Authored course with a high and a low line, run against the clock** | **Chosen.** Every jump can be tuned, it is replayable, and it has room to explore. |

## Pillars

1. **Hold forward and it flows.** Vaults, mantles, rolls and grabs happen on contact. Two buttons: jump, and slide/drop.
2. **Speed is earned.** Chaining *different* moves fills **Flow**. Flow raises top speed and multiplies score. Standing still drains it.
3. **You can read the route at a glance.** The macaw leads. **Marigold is for hands** (climb, hang, swing). **Turquoise is for feet** (wall-run). Scarlet belongs only to the macaw. Gold is only for things you want.

## Movement contract

Gravity 25 up, 34 down. Jump apex 2.05 m. Run 8.4 m/s, 11.2 m/s at full Flow.
Flat jump covers about 6 m at run, 8 m at full Flow. Normal gaps are 4 to 5 m, brave ones 6 to 7 m.

| Move | Trigger | Leaves into |
|---|---|---|
| Run, turn, stop | stick | anything |
| Jump | Space (120 ms coyote, 140 ms buffer, short tap = short hop) | air |
| Vault | run into something up to 1.25 m high and thin | run, keeps speed |
| Mantle | same but thick, or a ledge in reach | run |
| Slide | Shift while running | jump keeps the speed (slide hop) |
| Roll | land from more than 3.2 m, moving | run, keeps speed |
| Hang + shimmy | airborne near a ledge | up = mantle, jump = leap away, Shift = drop |
| Climb | jump or push into a wrapped trunk or vine wall | any direction, jump = leap |
| Wall-run | airborne along a wall, forward held | jump = kick off |
| Wall-kick | jump while touching any wall in the air | air, away from the wall; straight at a wall with room behind = backflip off it |
| Somersault | jump again in the air (standing or slow: a backflip) | run; caught short, she rolls out of it |
| Dive | Shift in the air, moving | dive roll, keeps speed |
| Swing (vine, bar) | airborne near it | jump = launch along the arc |
| Zipline | touch the handle | jump or the end of the line |
| Walk | hold Q, or half a stick | stops at edges instead of falling off |
| Turn the view forward | F, middle click, LB, double tap | |

Jumps bend slightly towards the spot you are aiming at, and letting go of the stick in the air brakes the jump. Look speed, camera follow, invert, rumble and sound are in Settings (`src/settings.js`).

## Iko, the Explorer

Built from a reference sheet (kept out of this repository, with the full-size models): high bun and long braid, teal tank top, brown harness, arm band,
fingerless gloves, thigh holster, olive cargo trousers, laced boots, brown and orange pack. 62,000 triangles, 2K colour and detail maps.

33 bones, including fingers, thumbs, forearm twist, toes and the pack. The braid is a separate 13-link chain that swings,
drags behind her and rests on the pack. Two layers of motion, blended so that nothing pops:

- **Recorded motion** for the big moves: sprint, three vaults, slide, three rolls, somersault, backflip, wall flip, dive.
  Each is fitted to the time and space the game gives it, and vaulting hands are planted on the thing being vaulted.
- **Contact motion** for what depends on the world: ledges, climbing, swinging, zipline, wall-running, landing. Hands and feet are solved to real grips.

Movement decides, animation follows. A flip never costs a grab or a landing (`tools/flips.mjs` checks this). Two quick taps give a full-height
jump with a flip, so the second tap is never wasted.

## Loading screen

She runs a looping track (vault, slide, somersault) in front of the sun. The frames are the game's own controller and motion, drawn by
`tools/loader.html` and saved with `tools/loader.mjs`, so if a move changes, redraw them. It moves only by CSS transform, which keeps it
smooth while the level is being built. The bar shows real steps. With reduced motion on she holds one pose.

## Look

A real jungle, lit low and warm from behind the course. Scanned ground and rock, leaf sheets with real light transmission, sun
shafts, wet stone and clear water. The macaw is as real as the rest, and still the only scarlet thing in the jungle.
The colour language below is unchanged. (The game was first called Macaw Run, and its saved-game keys keep the old name so nobody loses a best time.)

| | |
|---|---|
| Deep shade `#0B3B3C` | Leaf `#3E9A48` |
| Lit leaf `#B9DE4A` | Mist `#CDEBD6` |
| Sun stone `#D8C091` | Wet stone `#566B69` |
| Marigold (hands) `#FFAE1F` | Turquoise (feet) `#21C7B5` |
| Scarlet (macaw) `#E3322B` | Macaw blue `#1D67D2` |

## The macaw (`src/art/macaw.js`, built by `tools/bake/macaw`)

A scarlet macaw, modelled on photographs of real ones. `1_sculpt.py` (Blender) turns low cages into smooth skin with subdivision surfaces, sculpts brow, cheek,
keel and thighs with soft brushes, and works out the shading in the folds. `2_feathers.py` paints about 5,300 small feathers, the bare creased cheek, the horn of the bill and
the eye, draws eight kinds of flight and body feather with their undersides, and lays about 700 of them over the body as real pieces, plus the wings and tail. `3_pack.mjs` packs it into `assets/macaw`.
Each open wing is one skin over two bones. Sunlight shines through the long feathers.

Flies ahead along the route until Iko takes the Sun Idol. Then it swoops in during the slow moment, lands on her left shoulder and shuts its wings.
It rides while she stands, runs or jumps (wings half open for balance), and lifts off for flips, slides, rolls and the zipline. It is back on her shoulder for the results.

- The approach is flown relative to the shoulder, so it always ends on it however fast she is moving.
- Sitting is the flying body bent along its own spine, and the shut wings are their own feathers. `perch` in `src/main.js` picks the spot and says when she is steady.
- Her left arm stays low in the results pose, to keep that shoulder clear. `tools/perch.mjs` checks all of this.

## Two ways to play (`src/main.js`, `src/story.js`)

- **Expedition** (Begin) is the default. No clock, score, seeds or combo list; the page and mask count shows for a few seconds when it changes. Six journal pages lie a step or two off the fast line, are read on the move, and stay in the pause screen for good.
- **Time trial** has all of the scoring. Best times from the shorter course, before the shrine was added, are cleared once.
- **Shots** ease out of the game camera and back. Only the temple reveal asks for the controls, and any press gives them back. All of them are off with reduced motion.
- **The causeway** sheds blocks just behind her (`Fall`). That is dressing: what she stands on there never moves. **The river stones** really sink: 1.4 s after she lands, slowly at first (`L.sink`), and they are back when she respawns.

## Mood (`src/mood.js`)

Seven sets of numbers (sun, sky and ground bounce, room light, mist, god rays, shadow tint, highlight tint, contrast, colour, exposure) blended by where she is. After the idol is taken only `escape` and `shrine` count.

## Wear, wildlife, dirt

- `src/art/wear.js`: rubble at the foot of walls, chips on corners and rims, strangler roots, leaning trunks. None of it is solid, so it stays small or off the path.
- `src/life.js`: seven monkeys, six flocks, sixteen dragonflies.
- `uSoak` in the hero material: mud from slides, rolls and hard landings on soil, water from streams and falls; both fade. `uFlap` moves her clothes with speed.
- Heavy landings at speed make her stumble for two steps (`Animator.jolt`). It is a look only; the controls are not touched.

## Sound (`src/audio.js`)

All synthesised. Drive (0 to 1) follows speed, Flow and danger: strings and thumb piano at rest, then heartbeat drum, tom, shaker, low strings. Breathing follows effort. Reverb follows how much stone is around her.

## Course (about 50 s for a clean run, 1 to 2 minutes at first)

Medals: gold 60 s, silver 78 s, bronze 115 s. Zone splits and a gold spark show you against your own best run.

1. **Fern Floor**: run, vault, slide, hop the stream. Teaches the ground moves.
2. **The Old Giant**: climb the wrapped trunk, run the boughs 14 m up.
3. **The Gorge**: bars and vines over the river, waterfall beside you.
4. **Broken Causeway**: wall-run the murals, kick up the shaft, shimmy the ledge, climb the vine wall.
5. **Sun Court**: pillar hops, the temple stair, the Sun Idol.
6. **Way out**: the temple wakes. Zipline over the whole gorge to the dock.
7. **Drowned Shrine**: four sinking stones over the river, then the sun door the idol came from.

**Dangers.** Red is the colour of what hits. Four swinging logs (`L.rams` in `src/level.js`, drawn by `src/art/rams.js`): one before the Old Giant to learn on, two on the causeway, one in front of the idol. A log hangs 0.93 m above the ground at its lowest: sliding (0.82 m) always fits, standing is hit about 4 times in 10. A hit costs Flow and about a second, never the run. Put logs on flat ground only: she cannot slide up stairs. After the idol, every 1.7 s a rock is aimed at where she stands on the river (`Fall` in `src/story.js`); a red ring gives 1.3 s of warning.

Side routes hide five jade masks. Sun seeds mark the fast line. Falling costs time, never progress.

## How a frame is made (`src/post.js`)

1. Key light: one sun with a shadow map, broken up by a moving canopy pattern. Fill: a photographed forest (image-based light).
2. Solid world into a 4x multisampled HDR target. Surfaces are triplanar texture arrays with height blending, moss and wetness.
3. Half resolution: contact occlusion and an 11-step march through the shadow map for sun shafts, then a depth-aware blur.
4. Water, falls and particles, drawn over the finished world so they can refract and reflect it. Water absorbs light with depth.
5. Bloom: a bright pass, a mip chain, and one wide gather. ACES film curve, light sharpening and grain. Depth of field on the title and finish.

## Water (`src/art/water.js`)

- **Surface**: 60 waves, each moving at the speed real water gives its length, drawn into a tile every frame. Still pools are calm; fast water is rough.
- **Currents and foam**: solved once on the real level by `tools/bake/water.mjs map`. Run it again after changing the ground, pillars or falls.
- **Ripples**: a wave equation round the player. Steps push it, pillars and banks reflect it, falls stir it.
- **Refraction**: the view ray bends into the water and finds the bed behind it, with slight colour fringing. Moving bright lines fall on the bed.
- **Falls**: water is traced off each lip, sliding on rock and falling free. The sheet, torn clumps and splash all follow that path, so the pattern speeds up as it drops.

## Interface (`index.html`, `style.css`)

- Every button is a trail marker: a board with one nail, pointing the way. Marigold is the main choice, pale boards are the rest. Focus is a turquoise rim in the same shape.
- Titles and numbers are Big Shoulders, text is Familjen Grotesk. The game's name is two lines cut to one width, worn by `assets/worn.webp`.
- The flow bar has five steps, one for each multiplier. Its gaps sit at the real thresholds (`multOf` in `src/controller.js`): move both together.
- The opening and results are portraits: drawn at the screen's full sharpness, with only what is out of focus blurred (`pose`, `fit` in `src/main.js`). The run itself still scales its resolution to keep up.
- Phones swap to light models sooner and use a smaller shadow map (`PHONE` in `src/art/kit.js`).

## Stone (`src/art/ruins.js`, `src/art/materials.js`)

- Pillars are courses of uneven, chipped blocks with a carved frieze band and a cap; no two are the same.
- A rock scan gives depth: cracks and chips hide each other and cast small shadows within about 10 m.
- Weather: rain streaks, lichen, moss with bare patches, a dark wet band above the water, and running water beside the falls.

Quality steps down (resolution, then multisampling) when frames run late, climbs back when they do not, and is remembered.

## Assets

Iko's model and recorded moves were made with Higgsfield (123 credits: views 5, model 22, twelve moves at 8). `tools/bake/explorer/` turns
them into game files, in numbered steps; it needs the full-size models, which are not in this repository. Leaf sheets, bark, stone,
moss and wood are painted by `tools/bake/run.sh <workdir>`. Sound is synthesised. Sources and licences are in `CREDITS.md`.

## Measuring

`tools/perf.mjs` gives GPU time per frame along the course, `tools/passes.mjs <time>` what each part costs. Both use GPU timers, which
other apps on the same GPU still disturb: compare versions back to back, never against an old number.

`tools/feel.mjs` puts numbers on the controls, `tools/fuzz.mjs` plays at random looking for broken states, `tools/camera.mjs` checks the camera, and
`tools/input.mjs` drives real keyboard, mouse, touch and (simulated) gamepad input.
`tools/climb.mjs` checks that right is right on the screen on every trunk, vine wall and ledge. `tools/story.mjs` plays the expedition mode: shots, pages, sinking stones, ending. Run all six after touching movement, camera or menus.
The audit in `design/AUDIT.md` uses the hooks behind `?test` in `src/main.js`.
