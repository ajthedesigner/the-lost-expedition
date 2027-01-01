# The Lost Expedition

A third-person jungle parkour game for the browser: climb the Old Giant, swing across a gorge, wall-run a drowned causeway, take the Sun Idol, and carry it over a sinking river crossing to the shrine it was stolen from. A clean run takes about 50 seconds; finding the whole story takes longer.

![Title screen: Iko, the Explorer, on a jungle path with a scarlet macaw flying past](design/preview.jpg)

| The Gorge | Broken Causeway | Drowned Shrine |
|---|---|---|
| ![Swinging on a vine through the trees](design/gorge.jpg) | ![Wall-running along a turquoise mural](design/causeway.jpg) | ![Jumping between stones on the river towards the sun door](design/shrine.jpg) |

## Play it on your computer

There is nothing to install or build, but the game has to come from a web server; opening `index.html` as a file will not work. With Python 3, from this folder:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8000>. You need a browser with WebGL 2 and a reasonably strong graphics chip. Nothing is fetched from other sites, so it also runs offline.

## Controls

| | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Move | W A S D or arrows | Left stick | Left thumb |
| Jump, let go, kick off a wall | Space or click | A | Jump button |
| Flip | Jump again in the air | A in the air | Jump in the air |
| Slide, drop, dive roll | Shift or C | B or RT | Slide button |
| Walk, stop at edges | Hold Q | Stick half way | Thumb half way |
| Turn the view forward | F | LB | Double tap |
| Back to checkpoint | R | Y | Pause menu |

The keys can be changed in Settings.

Vaults, mantles and ledge grabs happen on contact. **Marigold** marks what you can hold, **turquoise** marks walls you can run on, **red** marks what will hit you, and the macaw shows the way.

## What is in it

- **The expedition**: the main way to play. Nothing on screen but the jungle, six pages of a lost journal to find, and an ending. The causeway breaks up behind you and the last stones do not hold.
- **Time trial**: the same course with clock, score, sun seeds, split times, medals (gold 60 s, silver 78 s, bronze 115 s) and a gold spark that replays your best run.
- **Flow**: chaining different moves raises your top speed, and in a time trial your score multiplier, up to x5. Standing still drains it.
- **Seven zones**, each with its own light. Falling costs time, never progress.
- **Wildlife**: monkeys that watch and then leave, birds that burst out of the leaves, dragonflies over the water.
- **Dangers**: swinging logs to time or slide under, and rocks that fall where you stand while you cross the river.
- **Side routes** hiding five jade masks, which chime and glow when you are close.
- **The macaw** guides you all the way, then lands on Iko's shoulder once she has the Sun Idol.
- **Settings** for look speed, camera follow, inverted view, rumble, camera shake and story shots, and separate volumes for music and effects, saved in your browser.
- **Continue**: an expedition is kept at every checkpoint, page and mask, so you can close the tab and carry on later.

## How it is made

Plain JavaScript modules and [three.js](https://threejs.org) r188, which is included in `vendor/`. No framework and no build step.

- **Movement decides, animation follows.** Physics runs in fixed steps with no graphics attached, so the whole course can be played and checked from the command line. Twelve recorded moves are blended with hands and feet placed on real grips.
- **Water** is 60 waves moving at their real speeds, plus ripples around the player, refraction, and waterfalls whose pattern speeds up as the water drops.
- **Light** is one sun with marched shafts, a photographed forest for fill, contact shadows, bloom and a film curve. Quality steps down when frames run late and back up when they do not.
- **Sound** is synthesised as you play; there are no audio files. Footsteps, breathing, insects and a score that builds with the run are all made from noise and tones.

More detail: [design notes](design/DESIGN.md) and the [audit](design/AUDIT.md) of what was measured, including the open items.

## Folders

```text
index.html, style.css   the page, menus and on-screen display
src/                    the game: movement, camera, level, animation, sound
src/art/                plants, stone, water, sky, macaw
assets/                 packed textures, character, macaw, fonts
vendor/                 three.js and meshoptimizer
tools/                  checks, measuring scripts and texture bakers
design/                 design notes, audit, early concept, pictures
```

## Checks

These need only a recent Node (22.15 or later):

```bash
node tools/sim.mjs      # a bot plays the course from start to finish
node tools/routes.mjs   # every side route and mask can be reached
node tools/climb.mjs    # left and right stay correct while climbing
node tools/fuzz.mjs     # random input, looking for broken states
```

The ones that open a browser, such as `tools/input.mjs`, also need Google Chrome, and `playwright-core` installed somewhere. `PW` is that `node_modules` folder and `URL` is the running game:

```bash
PW=/path/to/node_modules URL=http://127.0.0.1:8000/index.html node tools/input.mjs   # every way of playing
PW=/path/to/node_modules URL=http://127.0.0.1:8000/index.html node tools/keep.mjs    # carrying on, lost graphics, damaged saves
PW=/path/to/node_modules URL=http://127.0.0.1:8000/index.html node tools/hazards.mjs # logs, rocks, mask chime, changed keys
PW=/path/to/node_modules URL=http://127.0.0.1:8000/index.html node tools/soak.mjs    # many runs in a row, looking for memory that grows
```

## Known limits

- Drawing work is above the targets the audit sets, mostly from foliage. It ran at about 60 frames a second on the Mac it was made on.
- Phone layouts and touch were tested in a simulated phone browser, not yet on a real phone.
- The full-size character models are not included, so the scripts in `tools/bake/explorer/` cannot be run from this repository.

## Credits and rights

Sources and their licences are listed in [CREDITS.md](CREDITS.md). The character model and recorded moves were generated with [Higgsfield](https://higgsfield.ai).

The game itself has no licence yet, so permission to reuse or redistribute it is not granted.

Inspired by classic tomb-exploring adventure games. This is an independent project, not connected to or endorsed by any game publisher.
