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
