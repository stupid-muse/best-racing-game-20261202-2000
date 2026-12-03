// Copper Canyon Circuit — the race: countdown lights, laps, timing, positions
// and the results table. The player plus three rivals, three laps, and the
// chequered flag decides it.

import { Car } from './car.js';
import { RivalDriver } from './ai.js';
import {
  CAR_RADIUS, COUNTDOWN_MS, GO_FLASH_MS, LIGHT_MS, PLAYER_ACCEL, PLAYER_COLOUR, PLAYER_ACCENT,
  PLAYER_SILHOUETTE, PLAYER_TOP_SPEED, RIVALS, TOTAL_LAPS,
} from './config.js';

export const SCREENS = { TITLE: 'title', COUNTDOWN: 'countdown', RACE: 'race', RESULTS: 'results' };

export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const totalSeconds = ms / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const millis = Math.floor(ms % 1000);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export class Race {
  constructor(track, rng) {
    this.track = track;
    this.rng = rng;
    this.screen = SCREENS.TITLE;
    this.cars = [];
    this.drivers = [];
    this.player = null;
    this.countdownMs = 0;
    this.raceMs = 0;
    this.lapStartMs = 0;
    this.lapTimes = [];
    this.bestLapMs = null;
    this.lastLapMs = null;
    this.results = [];
    this.positions = [];
    this.goFlashMs = 0;       // green GO! flash, set when the lights go out
    this.autoDrive = false;   // screenshot mode: the game drives the player
    this.paused = false;
    this.message = '';
    this.messageMs = 0;
    this.buildGrid();
  }

  /** Line the four cars up on the grid behind the start line. */
  buildGrid() {
    const start = this.track.startPose();
    const slots = [
      { s: -46, lateral: -30, isPlayer: true },
      { s: -46, lateral: 30, isPlayer: false },
      { s: -96, lateral: -30, isPlayer: false },
      { s: -96, lateral: 30, isPlayer: false },
    ];
    this.cars = [];
    this.drivers = [];
    let rivalIndex = 0;
    for (const slot of slots) {
      const [cx, cy] = this.track.pointAt(slot.s);
      const heading = this.track.headingAt(slot.s);
      const px = cx + Math.cos(heading + Math.PI / 2) * slot.lateral;
      const py = cy + Math.sin(heading + Math.PI / 2) * slot.lateral;
      if (slot.isPlayer) {
        const car = new Car({
          x: px, y: py, heading, colour: PLAYER_COLOUR, accent: PLAYER_ACCENT,
          name: 'YOU', topSpeed: PLAYER_TOP_SPEED, accel: PLAYER_ACCEL, silhouette: PLAYER_SILHOUETTE,
        });
        car.trackS = ((slot.s % this.track.length) + this.track.length) % this.track.length;
        this.player = car;
        this.cars.push(car);
      } else {
        const spec = RIVALS[rivalIndex];
        const car = new Car({
          x: px, y: py, heading, colour: spec.colour, accent: spec.accent,
          name: spec.name, topSpeed: 0, accel: 0, silhouette: spec.silhouette,
        });
        car.trackS = ((slot.s % this.track.length) + this.track.length) % this.track.length;
        this.cars.push(car);
        this.drivers.push(new RivalDriver(car, spec));
        rivalIndex += 1;
      }
    }
    this.positions = this.cars.map((c) => c);
  }

  startRace() {
    this.buildGrid();
    this.screen = SCREENS.COUNTDOWN;
    this.countdownMs = COUNTDOWN_MS;
    this.raceMs = 0;
    this.lapStartMs = 0;
    this.lapTimes = [];
    this.bestLapMs = null;
    this.lastLapMs = null;
    this.results = [];
    this.paused = false;
  }

  /** Live positions, first to last, by total progress along the track. */
  updatePositions() {
    this.positions = [...this.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
      return b.totalProgress - a.totalProgress;
    });
  }

  playerPosition() {
    return this.positions.indexOf(this.player) + 1;
  }

  /**
   * Car-to-car contact: cars are circles. Overlapping cars are pushed apart
   * and trade the velocity component along the line between them, damped —
   * a scrape costs both cars a little speed and lights up their scrape flag
   * so the renderer can throw sparks.
   */
  resolveCollisions() {
    const minDist = CAR_RADIUS * 2;
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= minDist || dist === 0) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const push = (minDist - dist) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const relVx = b.vx - a.vx;
        const relVy = b.vy - a.vy;
        const relAlong = relVx * nx + relVy * ny;
        if (relAlong < 0) {
          const impulse = -relAlong * 0.72;
          a.vx -= nx * impulse; a.vy -= ny * impulse;
          b.vx += nx * impulse; b.vy += ny * impulse;
          a.vx *= 0.94; a.vy *= 0.94;
          b.vx *= 0.94; b.vy *= 0.94;
        }
        a.scrape = 1;
        b.scrape = 1;
      }
    }
  }

  update(dt, input) {
    if (this.screen === SCREENS.COUNTDOWN) {
      this.countdownMs -= dt * 1000;
      if (this.countdownMs <= 0) {
        this.screen = SCREENS.RACE;
        this.raceMs = 0;
        this.lapStartMs = 0;
        this.goFlashMs = GO_FLASH_MS;
      }
      return;
    }
    if (this.screen !== SCREENS.RACE || this.paused) return;
    this.raceMs += dt * 1000;
    if (this.messageMs > 0) this.messageMs -= dt * 1000;
    if (this.goFlashMs > 0) this.goFlashMs -= dt * 1000;

    // Player input (or the auto-driver in screenshot mode).
    const drive = this.autoDrive ? this.autoDriveInput() : input;
    if (!this.player.finished) {
      this.player.update(dt, {
        throttle: drive.up ? 1 : 0,
        brake: drive.down ? 1 : 0,
        steer: (drive.right ? 1 : 0) - (drive.left ? 1 : 0),
        drift: drive.drift,
      }, this.track);
    }
    for (const driver of this.drivers) {
      if (!driver.car.finished) driver.update(dt, this.track, this.player.totalProgress, this.raceMs, this.cars);
    }
    this.resolveCollisions();

    // Lap bookkeeping for the player.
    const lap = Math.min(TOTAL_LAPS, this.player.lap);
    if (this.player.lap > this.lapTimes.length + 1 && this.lapTimes.length < TOTAL_LAPS) {
      const lapMs = this.raceMs - this.lapStartMs;
      this.lapTimes.push(lapMs);
      this.lastLapMs = lapMs;
      this.bestLapMs = this.bestLapMs === null ? lapMs : Math.min(this.bestLapMs, lapMs);
      this.lapStartMs = this.raceMs;
      this.message = this.player.lap > TOTAL_LAPS ? 'FINISH!' : `LAP ${lap} / ${TOTAL_LAPS}`;
      this.messageMs = 1400;
    }

    // Finish: crossing the line after lap 3.
    for (const car of this.cars) {
      if (!car.finished && car.totalProgress >= TOTAL_LAPS * this.track.length) {
        car.finished = true;
        car.finishTimeMs = this.raceMs;
        this.results.push(car);
      }
    }
    if (this.player.finished && this.results.length === this.cars.length) {
      this.screen = SCREENS.RESULTS;
    } else if (this.player.finished && this.raceMs - this.player.finishTimeMs > 9000) {
      // Everyone else gets 9 seconds after the player finishes, then results.
      this.screen = SCREENS.RESULTS;
    }
    this.updatePositions();
  }

  /** Simple auto-driver for staged screenshots: chase the racing line. */
  autoDriveInput() {
    const car = this.player;
    // Off-track: aim back at the centreline just ahead to rejoin. In a
    // bend, look closer in so the car does not cut the corner.
    const bend = Math.abs(this.track.curvatureAhead(car.trackS, 260));
    const lookAhead = car.offTrack ? 70 : bend > 0.0012 ? 110 : 150 + car.speed * 0.5;
    const [tx, ty] = this.track.pointAt(car.trackS + lookAhead);
    const want = Math.atan2(ty - car.y, tx - car.x);
    let diff = want - car.heading;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const target = car.offTrack ? 250 : Math.max(150, car.topSpeed / (1 + bend * 900));
    return {
      up: car.speed < target,
      down: car.speed > target + 50,
      left: diff < -0.06,
      right: diff > 0.06,
      drift: false,
    };
  }

  /** Jump the player to a staged race state for screenshots. */
  stageForShot(stage) {
    this.startRace();
    this.screen = SCREENS.RACE;
    this.raceMs = 0;
    if (stage === 'race') {
      // Mid-pack, lap 1, staged just before the top S-curves so the settle
      // drive carries the whole field into the bend for the cover shot —
      // four different silhouettes cornering together, not a straight.
      this.placeCarAt(this.player, 0.30, -18, 260);
      this.placeCarAt(this.cars[1], 0.30, 26, 240);
      this.placeCarAt(this.cars[2], 0.295, -30, 230);
      this.placeCarAt(this.cars[3], 0.31, 10, 250);
      this.player.totalProgress = 0.30 * this.track.length;
      this.autoDrive = true;
    } else if (stage === 'finish') {
      // Final lap, player leading, metres from the chequered flag. Staged
      // just short of the line so the settle drive carries the player
      // across it while the field is still on the straight behind.
      this.placeCarAt(this.player, 2.982, 0, 280);
      this.placeCarAt(this.cars[1], 2.955, -28, 235);
      this.placeCarAt(this.cars[2], 2.94, 30, 225);
      this.placeCarAt(this.cars[3], 2.93, -10, 215);
      this.player.totalProgress = 2.982 * this.track.length;
      this.player.lap = 3;
      this.lapTimes = [48230, 47110];
      this.bestLapMs = 47110;
      this.raceMs = 134000;
      this.lapStartMs = this.raceMs - 47000;
      this.autoDrive = true;
    }
    this.updatePositions();
  }

  placeCarAt(car, lapFraction, lateral, speed = 0) {
    const s = lapFraction * this.track.length;
    const [cx, cy] = this.track.pointAt(s);
    const heading = this.track.headingAt(s);
    car.x = cx + Math.cos(heading + Math.PI / 2) * lateral;
    car.y = cy + Math.sin(heading + Math.PI / 2) * lateral;
    car.heading = heading;
    car.trackS = s;
    car.totalProgress = s;
    car.nearestIndex = 0;
    car.vx = Math.cos(heading) * speed;
    car.vy = Math.sin(heading) * speed;
  }

  /** Stage the results screen: a finished race the player won. */
  stageResults() {
    this.stageForShot('finish');
    this.player.finished = true;
    this.player.finishTimeMs = 135420;
    this.cars[1].finished = true; this.cars[1].finishTimeMs = 137980;
    this.cars[2].finished = true; this.cars[2].finishTimeMs = 139240;
    this.cars[3].finished = true; this.cars[3].finishTimeMs = 141050;
    this.raceMs = 141050;
    this.lapTimes = [48230, 47110, 40180];
    this.bestLapMs = 40180;
    this.lastLapMs = 40180;
    this.results = [this.player, this.cars[1], this.cars[2], this.cars[3]];
    this.screen = SCREENS.RESULTS;
    this.updatePositions();
  }
}
