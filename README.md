# Copper Canyon Circuit

[![make.fun](https://make.fun/badge.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/stupid-muse/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/stupid-muse/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original top-down racing game, built for the
[Make the best racing game](https://make.fun/c/best-racing-game-20261202-2000)
competition (also at https://make.fun/bounty/best-racing-game-20261202-2000).

## The game

Three laps around a dusty canyon loop against three rivals — VEX, JUNO and
MOSS. Brake early for the hairpin, drift the S-curves with the handbrake, and
be first across the chequered flag.

- **Complete race**: 3 laps, lap counter, live position (1st–4th), race clock,
  last/best lap times, a big speed readout, a minimap, and a chequered
  start/finish line.
- **Feel**: countdown lights, arcade drift physics, skid marks, off-track
  dust, a soft outer wall, and a WebAudio engine hum that follows your speed.
- **Depth**: rivals follow the racing line, brake for corners, and
  rubber-band so the field stays close for the whole race.
- **Controls**: W/↑ accelerate, S/↓ brake & reverse, A/D or ←/→ steer,
  Space handbrake drift, R reset to the track, P pause, M mute.
  The title and results screens also work with the mouse.
- **Offline**: static files only — no network requests, no assets, every
  pixel drawn in code.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/index.html` — the page; `game/src/main.js` boots the loop.
- `game/src/config.js` — tuning numbers and the track layout.
- `game/src/track.js` — the closed-loop spline, distances and lap math.
- `game/src/car.js` — arcade car physics (grip, drift, off-track).
- `game/src/ai.js` — rival drivers: racing line, corner braking, rubber-band.
- `game/src/race.js` — countdown, laps, timing, positions, results.
- `game/src/render.js` — track, cars, HUD, minimap and screens.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised engine and skid sounds (WebAudio).
- `game/src/shots.js` — staged screenshot hooks (`?shot=race` etc.).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
