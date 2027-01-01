# Gameplay and graphics audit, 1 January 2027 (second pass)

27 pictures (18 along a run, 9 fixed views), the movement tests, and a list of what a player would miss.

| Found | Now |
|---|---|
| Nothing could hurt her before the river, and the collapse was only for show | Four swinging logs, and river rocks that aim at whoever stands still |
| Mud from rolls turned her solid brown, face included | Patches on boots, knees and trousers, never the face; dries in about 40 s |
| Far trees were bare poles above their leaves; vines hung from nothing | Every trunk ends inside its crown, vines hang from leaves |
| The far river bank was bare red earth | Bush and trees |
| First view of the gorge washed out | Less haze and glare, colder light |
| Cliffs looked smeared downwards, walls repeated | Layered rock; stones of uneven size and colour with large stains |
| The zipline looked like a plastic pipe; the fire bowls were empty | Twisted rope; fire in the bowls and at the shrine |
| Masks gave no sign when near | A chime, and a glow that shows through the leaves |
| Keys could not be changed | Settings, with hints and tables following |
| Rare 0.7 m jumps in position | Still possible in the movement code, but seen as a quick slide |

Checks: routes, climbing, flips, story, interface, saves, macaw, every input device, the new `tools/hazards.mjs`, 600 rounds of random play and 8 runs in a row all pass. The bot finishes in 48.5 s, so the medals stay. Frame at 1440 x 900 x 1.5: GPU 13.3 ms on average (13.0 before), worst 958 draw calls (937 before).

Still open: no real players and no real phone yet, draw calls over 800, 18.8 MB download, English only. How hard the logs feel was judged by tests, not by people.

# Audit, 1 January 2027

Made with Claude Code Game Studios 1.3.0 (github.com/Donchitos/Claude-Code-Game-Studios, commit abc0de7), smallest process setting, engine Web. Worked from the checklists of `/project-stage-detect`, `/code-review`, `/perf-profile`, `/asset-audit`, `/balance-check`, `/security-audit`, `/smoke-check` and `/gate-check release`, by one reviewer: its separate specialist agents were not started.

Stage: Polish. Release gate at the smallest setting: **PASS** (smoke check clean, no open critical bugs known). The full setting would not pass: see "Still open".

| Check | Result |
|---|---|
| Smoke | Pass: routes, climbing, flips, macaw, story, interface, every input device |
| Graphics loss | **Was broken**: after an interruption the jungle came back black and bare. Now the game says so, loads again and offers Continue |
| Progress | **Was missing**: closing the tab lost the expedition. Now kept at every checkpoint, page and mask |
| Comfort settings | **Was missing**: separate music and effects volumes, and a switch for camera shake and story shots |
| Draw calls | Worst view 1,031, now 937. Still over the 800 this audit aimed for |
| Frame, 1440 x 900 at 1.5, this Mac | GPU 10.9 to 14.1 ms, 13.0 on average, of 16.7. Merging meshes did not change it |
| Long play | Pass: memory level at 19 MB over 16 runs in a row before the fixes, and over 8 after |
| Assets | No missing files, nothing unused. Download 18.8 MB |
| Security | No accounts, no network calls after loading, no secrets found. Damaged saves are ignored |
| Balance | A clumsy bot falls 0.07 times a run and takes 51 to 69 s; gold is 60 s. Not assessed with people |

## Still open

- Keys cannot be changed by the player. (Fixed the same day, see above.)
- 600 rounds of random play still find two brief position glitches: a dip under the ground by the causeway and a 0.7 m jump on a wall corner. Both correct themselves.
- No real players and no real phone yet.
- 18.8 MB is a long wait on a slow phone connection; most of it is the scanned stone and leaf pictures.
- Text is in English only and written into the code.

# Audit, 26 December 2026

Made with `threejs-qa-release` and the scorecard in `threejs-aaa-graphics-builder` (github.com/majidmanzarpour/threejs-game-skills, commit def2d5b).
Twelve captures: seven states on desktop (1280 or wider), five on a phone screen. All pass: no page errors, no blank pictures, real GPU.

## Found and fixed

| Found | Now |
|---|---|
| Opening character blurred by the depth-of-field pass, and drawn below screen resolution | Sharp: only out-of-focus parts are blurred, drawn at full resolution |
| Banner and hint overlapped on phones in landscape | Separate rows |
| Hint, tricks and touch controls showed through the pause menu | Hidden while paused |
| Pause menu was one long row of similar buttons | One column, main choice first |
| Phones got the full desktop load | 10 to 25% fewer triangles, 11 to 23% fewer draw calls, 64% fewer shadow pixels |

## Still open

Over the skill's starting budgets everywhere. Desktop copes (60 frames a second in play on this Mac); phones are untested on a real device.

| | Draw calls | Budget | Triangles | Budget |
|---|---|---|---|---|
| Desktop, worst | 792 | 300 | 2.44 M | 0.75 M |
| Phone, worst | 625 (was 703) | 150 | 1.80 M (was 2.40 M) | 0.30 M |

No single culprit: stone blocks and leaf clumps are about 40% of the view. The next step would be merging stone courses and using flat cards for far trees.

## Scorecard (0 to 3, my own judgement against the skill's reference pictures)

| | Score | Why |
|---|---|---|
| Art direction | 3 | Jungle, ruin, colour code and interface belong together |
| Hero | 3 | Rigged character, recorded moves, readable from behind |
| Obstacles | 2 | Clear by colour and shape; few kinds of danger |
| Rewards | 2 | Seeds, masks and idol read well; masks are easy to miss |
| World | 3 | Dense, layered, always shows the way on |
| Materials | 3 | Scanned stone with relief, wet edges, leaf light |
| Lighting | 3 | Low sun, shafts, controlled bloom |
| Effects and motion | 2 | Good dust, splash and leaves; nothing spectacular outside the finale |
| Interface | 2 | New this pass; not yet tried by players |
| Performance | 1 | Measured, but over budget and no phone test |

Average 2.4. The skill calls a game premium when nothing is below 2, so performance on phones is what stands in the way.
