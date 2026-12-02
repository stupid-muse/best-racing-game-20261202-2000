// Copper Canyon Circuit — rival drivers: follow the racing line, brake for
// corners, and rubber-band gently so the field stays close for a whole race.

import { RIVAL_ACCEL, RIVAL_RUBBER_BAND, RIVAL_TOP_SPEED } from './config.js';

export class RivalDriver {
  constructor(car, spec) {
    this.car = car;
    this.spec = spec;
    this.topSpeed = RIVAL_TOP_SPEED * spec.speedFactor;
    this.car.topSpeed = this.topSpeed;
    this.car.accel = RIVAL_ACCEL;
    this.wobblePhase = Math.random() * Math.PI * 2;
  }

  /** One AI step: steer toward a look-ahead point, brake when the road bends. */
  update(dt, track, playerProgress, elapsedMs) {
    const car = this.car;
    let targetS;
    let offset = this.spec.lineOffset;
    if (car.offTrack) {
      // Recovery: aim straight back at the centreline just ahead, no offset,
      // so a rival that ran wide rejoins instead of ploughing the grass.
      targetS = car.trackS + 70;
      offset = 0;
    } else {
      const bendAhead = Math.abs(track.curvatureAhead(car.trackS, 260));
      const lookAhead = bendAhead > 0.0012 ? 110 : 130 + car.speed * 0.55;
      targetS = car.trackS + lookAhead;
    }
    const [tx, ty] = track.pointAt(targetS);
    const heading = track.headingAt(targetS);
    // Lateral offset from the racing line, with a slow weave so rivals
    // do not look glued to the same groove.
    const weave = Math.sin(elapsedMs / 2400 + this.wobblePhase) * 10;
    const totalOffset = offset + weave;
    const px = tx + Math.cos(heading + Math.PI / 2) * totalOffset;
    const py = ty + Math.sin(heading + Math.PI / 2) * totalOffset;

    const dx = px - car.x;
    const dy = py - car.y;
    const want = Math.atan2(dy, dx);
    let diff = want - car.heading;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const steer = Math.max(-1, Math.min(1, diff * 2.4));

    // Brake early for corners: the sharper the bend ahead, the slower.
    const bend = Math.abs(track.curvatureAhead(car.trackS, 260));
    let cornerSpeed = this.topSpeed;
    if (bend > 0.0009) cornerSpeed = Math.min(cornerSpeed, 300);
    if (bend > 0.0016) cornerSpeed = Math.min(cornerSpeed, 215);

    // Rubber-band: a rival left behind hurries, one far ahead eases off.
    const gap = playerProgress - car.totalProgress;
    let bandedTop = cornerSpeed;
    if (gap > 350) bandedTop *= 1 + RIVAL_RUBBER_BAND;
    if (gap < -500) bandedTop *= 1 - RIVAL_RUBBER_BAND;

    const throttle = car.speed < bandedTop ? 1 : 0;
    const brake = car.speed > bandedTop + 40 ? 1 : 0;
    car.update(dt, { throttle, brake, steer, drift: false }, track);
  }
}
