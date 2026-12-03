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
  update(dt, track, playerProgress, elapsedMs, cars = []) {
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
    // Traffic: a car just ahead gets room — swing to the other side of the
    // road instead of driving through its bumper.
    let aheadCar = null;
    let aheadGap = Infinity;
    for (const other of cars) {
      if (other === car) continue;
      const gap = other.totalProgress - car.totalProgress;
      if (gap > 0 && gap < aheadGap) { aheadGap = gap; aheadCar = other; }
    }
    let dodge = 0;
    if (aheadCar && aheadGap < 110 && !car.offTrack) {
      dodge = (aheadCar.trackDist > car.trackDist ? -26 : 26) * (1 - aheadGap / 110);
    }
    const [tx, ty] = track.pointAt(targetS);
    const heading = track.headingAt(targetS);
    // Lateral offset from the racing line, with a slow weave so rivals
    // do not look glued to the same groove.
    const weave = Math.sin(elapsedMs / 2400 + this.wobblePhase) * 10;
    const totalOffset = offset + weave + dodge;
    const px = tx + Math.cos(heading + Math.PI / 2) * totalOffset;
    const py = ty + Math.sin(heading + Math.PI / 2) * totalOffset;

    const dx = px - car.x;
    const dy = py - car.y;
    const want = Math.atan2(dy, dx);
    let diff = want - car.heading;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const steer = Math.max(-1, Math.min(1, diff * 2.4));

    // Brake early for corners: corner speed falls smoothly as the bend
    // ahead sharpens, instead of two hard steps the car lurches between.
    const bend = Math.abs(track.curvatureAhead(car.trackS, 260));
    const cornerSpeed = Math.max(150, this.topSpeed / (1 + bend * 900));

    // Rubber-band: the further behind the player, the harder a rival
    // hurries; the further ahead, the more it eases off — a smooth pull
    // toward the player instead of two cliff edges.
    const gap = playerProgress - car.totalProgress;
    const band = Math.max(-1, Math.min(1, gap / 1200));
    let bandedTop = cornerSpeed * (1 + band * RIVAL_RUBBER_BAND * 2.0);

    // Do not rear-end the car ahead: when right behind it and roughly on
    // the same line, match its speed instead of grinding into its bumper.
    if (aheadCar && aheadGap < 55 && Math.abs(aheadCar.trackDist - car.trackDist) < 34 && bandedTop > aheadCar.speed) {
      bandedTop = Math.max(120, aheadCar.speed * 0.99);
    }

    const throttle = car.speed < bandedTop ? 1 : 0;
    const brake = car.speed > bandedTop + 40 ? 1 : 0;
    car.update(dt, { throttle, brake, steer, drift: false }, track);
  }
}
