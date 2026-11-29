# physics-sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/barubinan123-boop/physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/barubinan123-boop/physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**TOPPLEWORKS** — a 2D physics sandbox where you build it, then break it on purpose. 14 parts, 3 materials, 6 tools, 5 collapse trials, a 40-part yard — and a powder keg that settles every argument.

Build towers from wood beams and steel girders, weld them into triangles, hang anvils from balloon cranes, span the 4 m pit with a bridge, and launch an iron ball 12 m into the brass ring. Then start the 15-second quake, intensity 7, and find out what your engineering was really worth. Every part is a real rigid body: gravity, stacking, joints that strain and snap, balloons that lift, kegs that boom on a hard landing.

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 in desktop Chrome. No build step, no network — every file the game loads lives under `game/`.

## How to play

- **Build** (1): click to place the selected part. R or mouse wheel rotates the ghost.
- **Weld** (2): click two parts to weld them rigid. **Grab** (3): drag parts around.
- **Erase** (4): remove a part (50% refund). **Blast** (5): detonate a blast.
- **Anchor** (6): pin a part to the world.
- **Space**: pause. **W**: wind gust. **G**: gravity 1× / 0.5× / 1.6×. **Q**: start the quake. **C**: clear the yard.

## The 5 trials

| Trial | Goal | Reward |
| --- | --- | --- |
| Tower 8 m | Reach the red sky-line and hold it 10 s | +120 scrap |
| Bridge the Gap | Span the 4 m pit, roll a wheel across | +150 scrap |
| Catapult 12 m | Launch an iron ball into the brass ring | +180 scrap |
| Crane Lift | Lift the anvil onto the blue platform | +200 scrap |
| Quake Test | Survive 15 s at intensity 7 with 6+ parts standing | +220 scrap |

Clear all five and you are Master of the Yard (+500 score).

## Files

- `game/src/physics.js` — original 2D rigid-body engine (circles, boxes, SAT, sequential impulses, pin/weld/rope/spring joints)
- `game/src/parts.js` — the 14 parts, 3 materials, weld/pin/link builders
- `game/src/trials.js` — the 5 collapse trials and their pass conditions
- `game/src/render.js` — canvas renderer: materials, joints, particles, impact stars
- `game/src/audio.js` — all sounds synthesized with WebAudio, no audio files
- `game/src/ui.js` — HUD panels: tools, parts palette, trial checklist, yard meters
- `game/src/shots.js` — scripted scenes for the screenshots (real renders, seeded)
- `game/src/main.js` — the game: yard, input, trials clock, quake, explosions

---

<sub>Entered on [make.fun](https://make.fun/?ref=s0awek38&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
