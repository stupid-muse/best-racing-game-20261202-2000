// Copper Canyon Circuit — car physics: one arcade model shared by the player
// and the rivals. A car has a heading and a velocity vector; steering turns
// the heading, grip pulls the velocity back in line, and the handbrake lets
// the tail step out into a drift.

import {
  PLAYER_ACCEL, PLAYER_BRAKE, PLAYER_DRIFT_GRIP, PLAYER_GRIP,
  PLAYER_OFFTRACK_TOP_SPEED, PLAYER_REVERSE_ACCEL, PLAYER_TOP_SPEED,
  PLAYER_TURN_RATE, KMH_PER_PX, TRACK_HALF_WIDTH,
} from './config.js';

export class Car {
  constructor({ x, y, heading, colour, accent, name, topSpeed, accel, silhouette }) {
    this.x = x; this.y = y;
    this.heading = heading;
    this.vx = 0; this.vy = 0;
    this.colour = colour; this.accent = accent; this.name = name;
    this.silhouette = silhouette || 'classic';
    this.scrape = 0;            // 0..1, set to 1 on car-to-car contact, decays
    this.topSpeed = topSpeed; this.accel = accel;
    this.steer = 0;             // -1 (left) .. 1 (right), smoothed by update
    this.steerVisual = 0;
    this.drifting = false;
    this.offTrack = false;
    this.skid = 0;              // 0..1, how hard the tyres are sliding
    this.nearestIndex = 0;
    this.trackS = 0;            // distance along the centreline
    this.trackDist = 0;         // signed distance from the centreline
    this.totalProgress = 0;     // unwrapped distance: lap * length + s
    this.lap = 1;
    this.finished = false;
    this.finishTimeMs = null;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get kmh() { return Math.round(this.speed * KMH_PER_PX); }

  /** Drive one physics step. Input: throttle 0..1, brake 0..1, steer -1..1, drift bool. */
  update(dt, input, track) {
    const prevX = this.x;
    const prevY = this.y;
    const forwardX = Math.cos(this.heading);
    const forwardY = Math.sin(this.heading);
    const forwardSpeed = this.vx * forwardX + this.vy * forwardY;
    const rightX = -forwardY;
    const rightY = forwardX;
    const lateralSpeed = this.vx * rightX + this.vy * rightY;

    // Steering: sharper at low speed, steadier at full speed.
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / this.topSpeed);
    const steerTarget = input.steer * (1 - 0.45 * speedFactor);
    this.steer += (steerTarget - this.steer) * Math.min(1, dt * 10);
    this.steerVisual = this.steer;
    const direction = forwardSpeed >= 0 ? 1 : -1;
    this.heading += this.steer * PLAYER_TURN_RATE * (0.55 + 0.45 * speedFactor) * direction * dt * (input.drift ? 1.35 : 1);

    // Throttle / brake / reverse.
    const top = this.offTrack ? PLAYER_OFFTRACK_TOP_SPEED : this.topSpeed;
    if (input.throttle > 0 && forwardSpeed < top) {
      this.vx += forwardX * this.accel * input.throttle * dt;
      this.vy += forwardY * this.accel * input.throttle * dt;
    }
    if (input.brake > 0) {
      if (forwardSpeed > 12) {
        this.vx -= forwardX * PLAYER_BRAKE * input.brake * dt;
        this.vy -= forwardY * PLAYER_BRAKE * input.brake * dt;
      } else {
        this.vx -= forwardX * PLAYER_REVERSE_ACCEL * input.brake * dt;
        this.vy -= forwardY * PLAYER_REVERSE_ACCEL * input.brake * dt;
      }
    }

    // Grip: kill lateral velocity, slowly while drifting so the tail slides.
    this.drifting = input.drift && Math.abs(forwardSpeed) > 120 && Math.abs(this.steer) > 0.25;
    const grip = this.drifting ? PLAYER_DRIFT_GRIP : PLAYER_GRIP;
    const newLateral = lateralSpeed * Math.max(0, 1 - grip * dt);
    const newForward = this.vx * forwardX + this.vy * forwardY;
    this.vx = forwardX * newForward + rightX * newLateral;
    this.vy = forwardY * newForward + rightY * newLateral;
    this.skid = Math.min(1, Math.abs(newLateral) / 190 + (this.drifting ? 0.45 : 0));

    // Rolling drag and the off-track bog-down.
    const drag = this.offTrack ? 0.55 : 0.12;
    this.vx *= Math.max(0, 1 - drag * dt);
    this.vy *= Math.max(0, 1 - drag * dt);

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.scrape > 0) this.scrape = Math.max(0, this.scrape - dt * 1.6);

    // Where am I on the track? Progress is odometry: project this frame's
    // displacement onto the track tangent at the last known position, so it
    // can neither teleport (cutting the infield earns almost nothing) nor
    // freeze (a nearest-point jump can never stall it). When the car is on
    // the ribbon and the nearest reading agrees, snap to it to stop drift.
    const mdx = this.x - prevX;
    const mdy = this.y - prevY;
    const [ax, ay] = track.pointAt(this.trackS - 4);
    const [bx, by] = track.pointAt(this.trackS + 4);
    const tangentLen = Math.hypot(bx - ax, by - ay) || 1;
    const dsOdo = mdx * ((bx - ax) / tangentLen) + mdy * ((by - ay) / tangentLen);
    this.trackS = (((this.trackS + dsOdo) % track.length) + track.length) % track.length;
    this.totalProgress += dsOdo;

    const near = track.nearest(this.x, this.y);
    this.nearestIndex = near.index;
    this.trackDist = near.dist;
    this.offTrack = Math.abs(near.dist) > TRACK_HALF_WIDTH;
    if (!this.offTrack) {
      let dSync = near.s - this.trackS;
      if (dSync > track.length / 2) dSync -= track.length;
      if (dSync < -track.length / 2) dSync += track.length;
      if (Math.abs(dSync) < 150) this.trackS = near.s;
    }
    this.lap = Math.max(1, Math.floor(this.totalProgress / track.length) + 1);

    // Soft outer wall: deep in the rough, shove the car back to the ribbon.
    const outer = TRACK_HALF_WIDTH + 110;
    if (Math.abs(near.dist) > outer) {
      const push = Math.abs(near.dist) - outer;
      const nx = (this.x - near.cx) / (Math.abs(near.dist) || 1);
      const ny = (this.y - near.cy) / (Math.abs(near.dist) || 1);
      this.x -= nx * push;
      this.y -= ny * push;
      const outward = this.vx * nx + this.vy * ny;
      if (outward > 0) { this.vx -= nx * outward * 1.4; this.vy -= ny * outward * 1.4; }
    }
  }

  /** Snap the car back onto the centreline, facing the right way. */
  resetToTrack(track) {
    const [x, y] = track.pointAt(this.trackS);
    this.x = x; this.y = y;
    this.heading = track.headingAt(this.trackS);
    this.vx = 0; this.vy = 0;
  }
}
