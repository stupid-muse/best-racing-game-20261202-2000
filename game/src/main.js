// Copper Canyon Circuit — bootstrap and game loop: builds the track, the race
// and the renderer, then runs the fixed-step update and the draw each frame.
// Exposes window.__game for the screenshot driver and playtests.

import { Track } from './track.js';
import { Race, SCREENS } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { applyShot, shotParams } from './shots.js';
import { COUNTDOWN_MS } from './config.js';

const canvas = document.getElementById('game');
const track = new Track();
const race = new Race(track, Math.random);
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sound = new SoundEngine();
renderer.buildGrass(track);
renderer.snapCameraTo(race.player, 0.85);

const params = shotParams();
applyShot(race, params);
// Cover shot: pull the camera back so the whole canyon loop reads at once.
const coverZoom = params.shot === 'race' ? 0.66 : 0.85;

let lastNow = performance.now();
let countdownBeep = -1;
let pausedByHiddenTab = false;

document.addEventListener('visibilitychange', () => {
  if (document.hidden && race.screen === SCREENS.RACE) pausedByHiddenTab = true;
});

function handleMenus() {
  const click = input.takeClick();
  if (click) {
    sound.unlock();
    if (race.screen === SCREENS.TITLE && input.inside(race.titleButton, click.x, click.y)) {
      race.startRace();
    } else if (race.screen === SCREENS.RESULTS && input.inside(race.resultsButton, click.x, click.y)) {
      race.startRace();
    }
  }
  if (input.wasPressed('Enter')) {
    sound.unlock();
    if (race.screen === SCREENS.TITLE || race.screen === SCREENS.RESULTS) race.startRace();
  }
  if (input.wasPressed('KeyM')) sound.toggleMute();
  if (input.wasPressed('KeyP') && race.screen === SCREENS.RACE) race.paused = !race.paused;
  if (input.wasPressed('KeyR') && race.screen === SCREENS.RACE && !race.player.finished) {
    race.player.resetToTrack(track);
  }
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;

  handleMenus();
  if (pausedByHiddenTab) { race.paused = true; pausedByHiddenTab = false; }

  // Countdown beeps: one per light.
  if (race.screen === SCREENS.COUNTDOWN) {
    const light = Math.floor((COUNTDOWN_MS - race.countdownMs) / 750);
    if (light !== countdownBeep && light >= 0 && light < 3) {
      sound.beep(660, 110);
      countdownBeep = light;
    }
  } else {
    countdownBeep = -1;
  }

  // Title and results are static scenes; the countdown and the race run.
  if (race.screen !== SCREENS.TITLE && race.screen !== SCREENS.RESULTS) {
    race.update(dt, input);
  }

  // Camera: wide for the cover shot; in play the chase cam pulls back as
  // speed builds (0.85 standing still, 0.72 flat out) so speed is felt.
  if (race.screen === SCREENS.TITLE || race.screen === SCREENS.RESULTS) {
    // Title/results place their own camera; leave it alone.
  } else if (params.shot === 'race') {
    renderer.follow(race.player, coverZoom, dt);
  } else {
    const speedFrac = Math.min(1, race.player.speed / race.player.topSpeed);
    renderer.follow(race.player, 0.85 - 0.13 * speedFrac, dt);
  }

  // Skid marks while sliding or drifting.
  for (const car of race.cars) {
    if (car.skid > 0.5 && car.speed > 60) renderer.addSkid(car);
  }
  renderer.ageEffects(dt);

  sound.update(
    race.player.speed,
    race.player.topSpeed,
    race.player.skid,
    race.screen === SCREENS.RACE && !race.paused,
  );

  renderer.draw(race, input, now);
  requestAnimationFrame(frame);
}

// Debug / driver handle: the state the screenshot driver and playtests read.
window.__game = {
  race,
  track,
  world() {
    return {
      screen: race.screen,
      lap: race.player.lap,
      position: race.playerPosition(),
      speedKmh: race.player.kmh,
      raceMs: race.raceMs,
      bestLapMs: race.bestLapMs,
      playerProgress: race.player.totalProgress,
      offTrack: race.player.offTrack,
      cars: race.cars.map((c) => ({ name: c.name, lap: c.lap, progress: c.totalProgress, finished: c.finished })),
    };
  },
};

requestAnimationFrame(frame);
