[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![make.fun rank](https://make.fun/badge/best-soccer-game-20261207-1600/y7540590-blip/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![make.fun reward](https://make.fun/badge/best-soccer-game-20261207-1600/y7540590-blip/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# FLOODLIGHT CUP — Four-a-side Soccer

A complete 2D soccer game that plays offline in a desktop browser. EMBER (red)
takes on TIDE (blue) under the floodlights: four players a side, two-minute
matches, most goals wins. Control the player nearest the ball — it switches
automatically — and shape a move with passes, shots and sprints.

## How it plays

- **Move** with WASD or the arrow keys; **Shift** sprints and drains stamina.
- **Space** passes to the best-placed teammate; **click the pitch** to pass toward that spot.
- **K** shoots at goal — the ball rises as it travels.
- Run into the ball carrier to tackle; goalkeepers hold their line and rush loose balls.
- Teammates spread into space and make runs; opponents press the carrier and mark goalside.
- After a goal the conceding team kicks off again; the crowd jumps when the ball crosses the line.

## Under the hood

Plain static files, no build step and no network request: open `game/index.html`
in desktop Chrome (or run `node serve.ts` and open http://localhost:8080).
The match runs on a fixed 1/60 s step with a seeded generator, so a match played
from a fixed seed always unfolds the same way.

- `game/src/config.js` — pitch, teams, tuning numbers and colours
- `game/src/world.js` — the match: clock, kickoffs, goals, control switching
- `game/src/physics.js` — ball and player movement, passes, shots, tackles
- `game/src/ai.js` — teammates, opponents and the screenshot autopilot
- `game/src/render.js` — stands, pitch, players, scoreboard and screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised kick, whistle and crowd sounds
- `game/src/shots.js` — the three staged scenes behind `?shot=start|play|end`
- `game/src/random.js` — the seeded generator
- `game/src/main.js` — boot and the one loop

`main.ts` hands the game in: it copies `game/` and `screenshots/` to `/output`
and writes `/output/dossier.json` with the vendored make.fun library.
