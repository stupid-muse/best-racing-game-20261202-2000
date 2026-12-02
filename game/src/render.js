// Copper Canyon Circuit — all drawing: the canyon, the track ribbon, the
// cars, the skid marks, the HUD (lap, speed, position, times, minimap) and
// the title / countdown / results screens. Canvas 2D, no assets.

import { COLOURS, COUNTDOWN_MS, LIGHT_MS, TOTAL_LAPS, TRACK_HALF_WIDTH, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { SCREENS, formatTime } from './race.js';

const ORDINALS = ['1st', '2nd', '3rd', '4th'];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0, zoom: 0.85 };
    this.skids = [];      // fading tyre marks: {x1,y1,x2,y2,life}
    this.dust = [];       // off-track dust puffs: {x,y,r,life}
    this.grassPattern = null;
  }

  /** Pre-render the grass with speckles once, then blit it every frame. */
  buildGrass(track) {
    const off = document.createElement('canvas');
    off.width = 512; off.height = 512;
    const g = off.getContext('2d');
    g.fillStyle = COLOURS.grass;
    g.fillRect(0, 0, 512, 512);
    let seed = 1234567;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 2600; i += 1) {
      g.fillStyle = rand() > 0.5 ? COLOURS.grassDark : '#3a7031';
      g.globalAlpha = 0.25 + rand() * 0.4;
      const r = 1 + rand() * 3;
      g.beginPath();
      g.arc(rand() * 512, rand() * 512, r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // A few sand patches in the infield for the canyon look.
    for (let i = 0; i < 10; i += 1) {
      g.fillStyle = COLOURS.sand;
      g.globalAlpha = 0.08 + rand() * 0.08;
      g.beginPath();
      g.ellipse(rand() * 512, rand() * 512, 20 + rand() * 45, 12 + rand() * 25, rand() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    this.grassPattern = this.ctx.createPattern(off, 'repeat');
  }

  /** Follow the player, with a little look-ahead in the direction of travel. */
  follow(car, zoom, dt) {
    const look = 90;
    const tx = car.x + Math.cos(car.heading) * look;
    const ty = car.y + Math.sin(car.heading) * look;
    const k = Math.min(1, dt * 4);
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
    this.camera.zoom += (zoom - this.camera.zoom) * Math.min(1, dt * 2);
  }

  snapCameraTo(car, zoom) {
    this.camera.x = car.x;
    this.camera.y = car.y;
    this.camera.zoom = zoom;
  }

  draw(race, input, timeMs) {
    const ctx = this.ctx;
    const { track } = race;
    ctx.save();
    ctx.fillStyle = '#10160f';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    if (race.screen === SCREENS.TITLE) {
      this.drawTitleScreen(race, input);
      ctx.restore();
      return;
    }
    if (race.screen === SCREENS.RESULTS) {
      this.drawWorld(race, timeMs);
      this.drawResults(race, input);
      ctx.restore();
      return;
    }

    this.drawWorld(race, timeMs);
    this.drawHud(race);
    if (race.screen === SCREENS.COUNTDOWN) this.drawCountdown(race);
    if (race.paused) this.drawPaused();
    ctx.restore();
  }

  drawWorld(race, timeMs) {
    const ctx = this.ctx;
    const { track } = race;
    const cam = this.camera;
    ctx.save();
    ctx.translate(VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // Grass.
    if (this.grassPattern) {
      ctx.fillStyle = this.grassPattern;
      ctx.fillRect(cam.x - VIEW_WIDTH / cam.zoom, cam.y - VIEW_HEIGHT / cam.zoom,
        (VIEW_WIDTH / cam.zoom) * 2, (VIEW_HEIGHT / cam.zoom) * 2);
    } else {
      ctx.fillStyle = COLOURS.grass;
      ctx.fillRect(cam.x - 2000, cam.y - 2000, 4000, 4000);
    }

    this.drawTrack(ctx, track);
    this.drawSkids(ctx);
    this.drawDust(ctx);
    // Rivals first, player on top.
    for (const car of race.cars) if (car !== race.player) this.drawCar(ctx, car, timeMs);
    this.drawCar(ctx, race.player, timeMs);
    ctx.restore();
  }

  drawTrack(ctx, track) {
    const pts = track.points;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    // Red/white curbs: two dashed strokes just outside the asphalt edge.
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.setLineDash([46, 46]);
    ctx.lineDashOffset = 0;
    ctx.strokeStyle = COLOURS.curbRed;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 16;
    path(); ctx.stroke();
    ctx.lineDashOffset = 46;
    ctx.strokeStyle = COLOURS.curbWhite;
    path(); ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt ribbon with pale edge lines.
    ctx.strokeStyle = COLOURS.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    path(); ctx.stroke();
    ctx.strokeStyle = COLOURS.asphaltEdge;
    ctx.lineWidth = 4;
    path(); ctx.stroke();
    ctx.strokeStyle = COLOURS.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 10;
    path(); ctx.stroke();
    // Centre dashes.
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = 'rgba(232, 232, 232, 0.55)';
    ctx.lineWidth = 3;
    path(); ctx.stroke();
    ctx.setLineDash([]);
    this.drawFinishLine(ctx, track);
  }

  drawFinishLine(ctx, track) {
    const [x, y] = track.pointAt(0);
    const heading = track.headingAt(0);
    const half = TRACK_HALF_WIDTH;
    const rows = 2; const cols = 8;
    const cellW = (half * 2) / cols;
    const cellH = 9;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading + Math.PI / 2);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.fillRect(-half + c * cellW, -cellH + r * cellH, cellW, cellH);
      }
    }
    ctx.restore();
    // "START / FINISH" painted on the asphalt just past the line.
    ctx.save();
    ctx.translate(x + Math.cos(heading) * 52, y + Math.sin(heading) * 52);
    ctx.rotate(heading);
    ctx.fillStyle = 'rgba(245, 245, 245, 0.85)';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', 0, 9);
    ctx.restore();
  }

  drawCar(ctx, car, timeMs) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    roundRect(ctx, -20, -11 + 4, 42, 24, 8); ctx.fill();
    // Body: a long nose, a cabin, a spoiler — silhouettes differ by colour.
    ctx.fillStyle = car.colour;
    roundRect(ctx, -21, -12, 42, 24, 8); ctx.fill();
    ctx.fillStyle = car.accent;
    roundRect(ctx, -6, -10, 14, 20, 4); ctx.fill();       // cabin band
    ctx.fillStyle = 'rgba(20, 30, 40, 0.85)';
    roundRect(ctx, -2, -8, 9, 16, 3); ctx.fill();          // windshield
    ctx.fillStyle = car.accent;
    ctx.fillRect(17, -12, 4, 24);                          // front wing
    ctx.fillStyle = '#222';
    ctx.fillRect(-21, -13, 4, 5); ctx.fillRect(-21, 8, 4, 5); // spoiler
    // Headlights.
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(20, -9, 2, 4); ctx.fillRect(20, 5, 2, 4);
    // Wheels: darker when steering, angled on the front axle.
    ctx.fillStyle = '#141414';
    const steerAngle = car.steerVisual * 0.35;
    for (const [wx, wy, front] of [[13, -13, true], [13, 9, true], [-13, -13, false], [-13, 9, false]]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (front) ctx.rotate(steerAngle);
      ctx.fillRect(-6, -2.5, 12, 5);
      ctx.restore();
    }
    // Drift smoke puffs trail from the rear wheels.
    if (car.skid > 0.55 && Math.random() < 0.6) {
      this.dust.push({ x: car.x - Math.cos(car.heading) * 18, y: car.y - Math.sin(car.heading) * 18, r: 6 + Math.random() * 8, life: 0.7 });
    }
    ctx.restore();
    // Name tag above rivals.
    if (car.name !== 'YOU') {
      ctx.save();
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(car.name, car.x + 1, car.y - 25 + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(car.name, car.x, car.y - 25);
      ctx.restore();
    }
    void timeMs;
  }

  drawSkids(ctx) {
    for (let i = this.skids.length - 1; i >= 0; i -= 1) {
      const s = this.skids[i];
      ctx.strokeStyle = `rgba(20, 20, 20, ${0.5 * s.life})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  drawDust(ctx) {
    for (let i = this.dust.length - 1; i >= 0; i -= 1) {
      const d = this.dust[i];
      ctx.fillStyle = `rgba(210, 200, 170, ${0.35 * d.life})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * (1.6 - d.life * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Age the tyre marks and dust; called once per frame. */
  ageEffects(dt) {
    for (let i = this.skids.length - 1; i >= 0; i -= 1) {
      this.skids[i].life -= dt * 0.25;
      if (this.skids[i].life <= 0) this.skids.splice(i, 1);
    }
    for (let i = this.dust.length - 1; i >= 0; i -= 1) {
      this.dust[i].life -= dt * 0.9;
      if (this.dust[i].life <= 0) this.dust.splice(i, 1);
    }
    if (this.skids.length > 500) this.skids.splice(0, this.skids.length - 500);
    if (this.dust.length > 200) this.dust.splice(0, this.dust.length - 200);
  }

  /** Record a skid segment from a car's rear wheels. */
  addSkid(car) {
    const back = 16;
    const bx = car.x - Math.cos(car.heading) * back;
    const by = car.y - Math.sin(car.heading) * back;
    const px = Math.cos(car.heading + Math.PI / 2);
    const py = Math.sin(car.heading + Math.PI / 2);
    for (const side of [-9, 9]) {
      this.skids.push({
        x1: bx + px * side, y1: by + py * side,
        x2: bx + px * side - car.vx * 0.016, y2: by + py * side - car.vy * 0.016,
        life: 1,
      });
    }
  }

  // ---- HUD and screens (screen space) ----

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = COLOURS.hudPanel;
    roundRect(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(245, 242, 232, 0.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 10); ctx.stroke();
  }

  drawHud(race) {
    const ctx = this.ctx;
    const player = race.player;
    const pos = race.playerPosition();
    const lap = Math.min(TOTAL_LAPS, player.lap);

    // Top-left: lap + position.
    this.panel(ctx, 18, 16, 250, 92);
    ctx.fillStyle = COLOURS.hudAccent;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${lap}/${TOTAL_LAPS}`, 34, 54);
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${ORDINALS[pos - 1] ?? pos}  / 4`, 34, 90);

    // Top-centre: race clock + best lap.
    this.panel(ctx, VIEW_WIDTH / 2 - 150, 16, 300, 92);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(formatTime(race.raceMs), VIEW_WIDTH / 2, 52);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = 'rgba(245, 242, 232, 0.8)';
    ctx.fillText(`BEST LAP  ${formatTime(race.bestLapMs)}`, VIEW_WIDTH / 2, 84);
    if (race.lastLapMs !== null) {
      ctx.fillText(`LAST LAP  ${formatTime(race.lastLapMs)}`, VIEW_WIDTH / 2, 108);
    }

    // Bottom-right: big speed readout + speed bar.
    this.panel(ctx, VIEW_WIDTH - 268, VIEW_HEIGHT - 118, 250, 100);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(String(player.kmh), VIEW_WIDTH - 66, VIEW_HEIGHT - 50);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = COLOURS.hudAccent;
    ctx.fillText('km/h', VIEW_WIDTH - 30, VIEW_HEIGHT - 50);
    const frac = Math.min(1, player.speed / player.topSpeed);
    ctx.fillStyle = 'rgba(245, 242, 232, 0.25)';
    ctx.fillRect(VIEW_WIDTH - 250, VIEW_HEIGHT - 34, 214, 8);
    ctx.fillStyle = frac > 0.85 ? '#e5484d' : COLOURS.hudAccent;
    ctx.fillRect(VIEW_WIDTH - 250, VIEW_HEIGHT - 34, 214 * frac, 8);

    // Off-track warning.
    if (player.offTrack && race.screen === 'race') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff5a4d';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('OFF TRACK — SLOW DOWN', VIEW_WIDTH / 2, VIEW_HEIGHT - 140);
    }

    // Lap-change / finish flash message.
    if (race.messageMs > 0) {
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, race.messageMs / 400);
      ctx.fillStyle = COLOURS.hudAccent;
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(race.message, VIEW_WIDTH / 2, 190);
      ctx.globalAlpha = 1;
    }

    this.drawMinimap(ctx, race);
  }

  drawMinimap(ctx, race) {
    const { track } = race;
    const w = 190; const h = 132;
    const x0 = 18; const y0 = VIEW_HEIGHT - h - 18;
    this.panel(ctx, x0, y0, w, h);
    const b = track.bounds;
    const sx = (w - 24) / (b.maxX - b.minX);
    const sy = (h - 24) / (b.maxY - b.minY);
    const scale = Math.min(sx, sy);
    const ox = x0 + 12 + ((w - 24) - (b.maxX - b.minX) * scale) / 2;
    const oy = y0 + 12 + ((h - 24) - (b.maxY - b.minY) * scale) / 2;
    const mapX = (wx) => ox + (wx - b.minX) * scale;
    const mapY = (wy) => oy + (wy - b.minY) * scale;
    ctx.strokeStyle = 'rgba(245, 242, 232, 0.85)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach(([px, py], i) => { if (i === 0) ctx.moveTo(mapX(px), mapY(py)); else ctx.lineTo(mapX(px), mapY(py)); });
    ctx.closePath();
    ctx.stroke();
    // Start line tick.
    const [sx0, sy0] = track.pointAt(0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mapX(sx0) - 3, mapY(sy0) - 3, 6, 6);
    // Cars as dots.
    for (const car of race.cars) {
      ctx.fillStyle = car === race.player ? '#ffb020' : car.colour;
      ctx.beginPath();
      ctx.arc(mapX(car.x), mapY(car.y), car === race.player ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  drawCountdown(race) {
    const ctx = this.ctx;
    const lit = Math.min(3, Math.floor((COUNTDOWN_MS - race.countdownMs) / LIGHT_MS) + 1);
    const cx = VIEW_WIDTH / 2;
    for (let i = 0; i < 3; i += 1) {
      const x = cx - 90 + i * 90;
      ctx.beginPath();
      ctx.arc(x, 300, 34, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(20, 20, 20, 0.8)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 242, 232, 0.6)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('GET READY', cx, 380);
  }

  drawPaused() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 10);
    ctx.font = '24px sans-serif';
    ctx.fillText('Press P to resume — R to reset to the track', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 34);
  }

  drawTitleScreen(race, input) {
    const ctx = this.ctx;
    // Backdrop: the whole track from above, slowly panning.
    const t = performance.now() / 1000;
    const cx = 1750 + Math.cos(t * 0.07) * 500;
    const cy = 1150 + Math.sin(t * 0.05) * 300;
    this.camera.x = cx; this.camera.y = cy; this.camera.zoom = 0.42;
    this.drawWorld(race, t * 1000);
    ctx.fillStyle = 'rgba(10, 14, 10, 0.45)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.hudAccent;
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('COPPER CANYON', VIEW_WIDTH / 2, 190);
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('CIRCUIT', VIEW_WIDTH / 2, 280);
    ctx.font = '26px sans-serif';
    ctx.fillStyle = 'rgba(245, 242, 232, 0.9)';
    ctx.fillText('3 laps · 4 cars · one dusty canyon loop — beat VEX, JUNO and MOSS to the flag', VIEW_WIDTH / 2, 336);

    // Start button (mouse) + keys.
    const bx = VIEW_WIDTH / 2 - 170; const by = 420; const bw = 340; const bh = 72;
    const hover = input.mouseX >= bx && input.mouseX <= bx + bw && input.mouseY >= by && input.mouseY <= by + bh;
    ctx.fillStyle = hover ? '#ffc94d' : COLOURS.hudAccent;
    roundRect(ctx, bx, by, bw, bh, 12); ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('START RACE', VIEW_WIDTH / 2, by + 47);
    race.titleButton = { x: bx, y: by, w: bw, h: bh };

    ctx.fillStyle = COLOURS.hudText;
    ctx.font = '22px sans-serif';
    ctx.fillText('W / ↑  accelerate      S / ↓  brake & reverse      A D / ← →  steer', VIEW_WIDTH / 2, 560);
    ctx.fillText('SPACE  handbrake drift      R  reset to track      P  pause      M  mute', VIEW_WIDTH / 2, 594);
    ctx.fillText('Click START or press Enter — first across the line after 3 laps wins.', VIEW_WIDTH / 2, 640);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = 'rgba(245, 242, 232, 0.6)';
    ctx.fillText('An original game — no network, no assets, everything drawn in code.', VIEW_WIDTH / 2, 740);
  }

  drawResults(race, input) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10, 14, 10, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    const playerPos = race.positions.indexOf(race.player) + 1;
    ctx.fillStyle = playerPos === 1 ? COLOURS.hudAccent : COLOURS.hudText;
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText(playerPos === 1 ? 'YOU WIN!' : `YOU FINISHED ${ORDINALS[playerPos - 1]}`, VIEW_WIDTH / 2, 130);
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = '24px sans-serif';
    ctx.fillText(`Your time ${formatTime(race.player.finishTimeMs)}  ·  Best lap ${formatTime(race.bestLapMs)}`, VIEW_WIDTH / 2, 176);

    // Results table.
    const tx = VIEW_WIDTH / 2 - 260; const ty = 220; const rowH = 52;
    this.panel(ctx, tx, ty, 520, rowH * 4 + 40);
    ctx.font = 'bold 26px sans-serif';
    race.positions.forEach((car, i) => {
      const y = ty + 44 + i * rowH;
      ctx.textAlign = 'left';
      ctx.fillStyle = car === race.player ? COLOURS.hudAccent : COLOURS.hudText;
      ctx.fillText(`${i + 1}.  ${car.name}`, tx + 24, y);
      ctx.textAlign = 'right';
      const gap = i === 0 ? formatTime(car.finishTimeMs) : `+${((car.finishTimeMs - race.positions[0].finishTimeMs) / 1000).toFixed(3)}s`;
      ctx.fillText(gap, tx + 496, y);
    });

    const bx = VIEW_WIDTH / 2 - 170; const by = 560; const bw = 340; const bh = 72;
    const hover = input.mouseX >= bx && input.mouseX <= bx + bw && input.mouseY >= by && input.mouseY <= by + bh;
    ctx.fillStyle = hover ? '#ffc94d' : COLOURS.hudAccent;
    roundRect(ctx, bx, by, bw, bh, 12); ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.font = 'bold 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RACE AGAIN', VIEW_WIDTH / 2, by + 47);
    race.resultsButton = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = 'rgba(245, 242, 232, 0.85)';
    ctx.font = '22px sans-serif';
    ctx.fillText('Click RACE AGAIN or press Enter', VIEW_WIDTH / 2, 680);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
