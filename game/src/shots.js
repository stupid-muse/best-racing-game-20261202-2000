// Copper Canyon Circuit — staged screenshot hooks. A `?shot=` query stages a
// real moment of the game (title, mid-race, finish straight, results) and
// sets window.__shotReady once the scene has settled, so the screenshot
// driver knows when to capture. Nothing here edits pixels: every shot is a
// live render of the game itself.

import { SCREENS } from './race.js';

/** Parse ?shot=<name>&seed=<n> from the page URL. */
export function shotParams() {
  const q = new URLSearchParams(window.location.search);
  return { shot: q.get('shot') || '', seed: Number(q.get('seed') || '7') };
}

export function applyShot(race, params) {
  const { shot } = params;
  if (!shot) return false;
  if (shot === 'title') {
    race.screen = SCREENS.TITLE;
    window.__shotReady = true;
    return true;
  }
  if (shot === 'race') {
    race.stageForShot('race');
    // Let the auto-driver settle the pack onto the racing line.
    setTimeout(() => { window.__shotReady = true; }, 2600);
    return true;
  }
  if (shot === 'finish') {
    race.stageForShot('finish');
    setTimeout(() => { window.__shotReady = true; }, 1000);
    return true;
  }
  if (shot === 'results') {
    race.stageResults();
    window.__shotReady = true;
    return true;
  }
  return false;
}
