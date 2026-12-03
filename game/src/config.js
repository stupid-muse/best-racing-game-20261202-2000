// Copper Canyon Circuit — tuning constants and track layout.
// One file, one job: every number the rest of the game balances on lives here.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;

// Race rules.
export const TOTAL_LAPS = 3;
export const RIVAL_COUNT = 3;

// Track shape: control points of the closed loop (world units, y grows down).
// A long bottom straight, a hairpin on the left, S-curves across the top and
// a sweeping right-hander — a shape you can recognise from one screenshot.
export const TRACK_POINTS = [
  [900, 1780], [1500, 1860], [2620, 1760], [3020, 1320],
  [2880, 820], [2320, 540], [1820, 760], [1420, 460],
  [820, 540], [460, 980], [760, 1400],
];
export const TRACK_HALF_WIDTH = 62;
export const TRACK_SAMPLES = 720;

// Car physics (player). Speeds are px/s; the HUD shows speed * KMH_PER_PX.
export const PLAYER_ACCEL = 460;
export const PLAYER_BRAKE = 720;
export const PLAYER_REVERSE_ACCEL = 260;
export const PLAYER_TOP_SPEED = 565;
export const PLAYER_OFFTRACK_TOP_SPEED = 215;
export const PLAYER_TURN_RATE = 2.9;
export const PLAYER_GRIP = 7.5;
export const PLAYER_DRIFT_GRIP = 2.4;
export const KMH_PER_PX = 0.62;

// Rival cars: a little slower on the straights, kept close by rubber-banding.
export const RIVAL_TOP_SPEED = 505;
export const RIVAL_ACCEL = 430;
export const RIVAL_RUBBER_BAND = 0.09;

// Rivals: name, colour, silhouette, accent, top-speed factor, racing-line offset.
// Each silhouette is drawn differently in render.js, so the field can be told
// apart by shape alone, not just by paint.
export const RIVALS = [
  { name: 'VEX',   colour: '#e5484d', accent: '#ffd166', silhouette: 'wedge',  speedFactor: 1.00, lineOffset: -26 },
  { name: 'JUNO',  colour: '#3e7bfa', accent: '#ffffff', silhouette: 'tourer', speedFactor: 0.97, lineOffset: 24 },
  { name: 'MOSS',  colour: '#2f9e44', accent: '#ffe066', silhouette: 'boxy',   speedFactor: 0.94, lineOffset: 0 },
];
export const PLAYER_COLOUR = '#ffb020';
export const PLAYER_ACCENT = '#1a1a1a';
export const PLAYER_SILHOUETTE = 'classic';

// Car-to-car contact: cars collide as circles of this radius.
export const CAR_RADIUS = 17;

// How long the green GO! flash stays up after the lights go out.
export const GO_FLASH_MS = 900;

// Countdown and timing.
export const COUNTDOWN_MS = 3000;
export const LIGHT_MS = 750;

// Colours.
export const COLOURS = {
  grass: '#2c5d2a',
  grassDark: '#27511f',
  asphalt: '#3a3f46',
  asphaltEdge: '#e8e8e8',
  curbRed: '#d43d2a',
  curbWhite: '#f2f2f2',
  sand: '#b89a5e',
  hudPanel: 'rgba(12, 16, 12, 0.72)',
  hudText: '#f5f2e8',
  hudAccent: '#ffb020',
};
