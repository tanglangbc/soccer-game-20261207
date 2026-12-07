# Sunset Strikers — 5-a-side Street Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/tanglangbc/soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/tanglangbc/soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Sunset Strikers is an original 5-a-side street soccer game that plays
offline in a desktop browser from its own static files — no network
requests, no libraries, no audio files. You captain the Sunset Strikers
of Amber Quay against the Harbor Rovers of North Pier in 90-second
matches under the floodlights: pass, press, sprint, tackle and shoot
your way to full time.

## What is in the game

- **A complete match**: kickoff, a 90-second clock that runs 00:00 to
  90:00, goals, a goal celebration with confetti and a roaring crowd,
  and a full-time screen with match stats and a restart.
- **5 v 5 with real AI roles**: a keeper who holds his line and dives at
  shots on target, defenders who hold shape and cut passing lanes,
  a midfielder who links play, and a striker who hunts the goal.
  Your four AI teammates position, support and make runs; the nearest
  outfielder presses the ball carrier.
- **Depth that rewards shaping a move**: passing to the best lane (not
  just the nearest mate), three shot types — Driven, Placed (aim with
  the mouse) and Chip (a soft tap lifts the ball over the keeper) —
  with a power bar that charges while you hold shoot, tackles with a
  lunge and a steal chance, and stamina: sprinting drains it, resting
  restores it, and an exhausted player slows down.
- **Feel and polish**: a ball with friction, spin, post bounces and a
  motion trail; a crowd of 240 fans who jump and wave scarves on every
  goal; fully synthesized WebAudio sounds — boot thump, whistle,
  tackle thud, post ping and a crowd bed that swells into a roar.
- **Three difficulties**: Amateur, Pro and Legend change the Rovers'
  press speed, reaction time and keeper reach. Pick one on the title
  screen with keys 1 / 2 / 3 or a click.
- **Match stats at full time**: shots and shots on target, passes
  completed, tackles won, saves, possession, distance sprinted and
  your best moment of the match.

## Controls

| Key / mouse | Action |
| --- | --- |
| WASD / arrow keys | Move the controlled player (yellow ring) |
| Space | Pass to the best teammate in your aim direction |
| J or left click (hold) | Charge a shot — release to shoot |
| Mouse | Aim placed shots at a corner of the goal |
| K | Tackle / lunge for the ball when defending |
| Shift | Sprint (drains stamina) |
| Tab | Switch to the next-nearest teammate |
| Enter | Kick off from the title screen |
| R | Restart the match |
| P | Pause |
| M | Mute |

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` through any static file server. The game
needs nothing but its own files under `game/`.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
`buildDossier` from `vendor/makefun-game.ts`.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: canvas + module entry |
| `game/src/main.js` | Match state machine, rules, loop, debug hook |
| `game/src/config.js` | Pitch, teams, formations, tuning, seeded RNG |
| `game/src/physics.js` | Ball physics, walls, posts, goal detection |
| `game/src/players.js` | Squads and AI: positioning, pressing, keeper dives |
| `game/src/render.js` | Pitch, crowd, players, ball, HUD and screens |
| `game/src/input.js` | Keyboard + mouse state |
| `game/src/audio.js` | Synthesized WebAudio sounds (no audio files) |
| `game/src/shots.js` | Deterministic staged screenshots (`?shot=`) |

Screenshots are staged renders of the game's own code: `?shot=start`
(title spec sheet), `?shot=play` (live match, 2–1, shot charging),
`?shot=goal` (celebration, 3–1) and `?shot=win` (full-time stats).
Each takes a fixed `?seed=` and renders one frozen frame, so a
re-capture is byte-identical.

## Entry

- Competition: **best-soccer-game-20261207-1600** — "Make the best
  soccer game", make.fun
- Entrant: **tanglangbc** (GitHub), wallet
  `GChJDP1krvg6HJNRaDHdzGsyegeuHVEFswrdak8sMSgR`
- License: MIT (see `LICENSE`)
