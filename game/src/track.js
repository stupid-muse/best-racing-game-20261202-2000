// Copper Canyon Circuit — the track: a closed Catmull-Rom spline through the
// control points, sampled into a centreline with cumulative distance so any
// car can ask "where am I on the track?" and "how far along am I?".

import { TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const pts = TRACK_POINTS;
    const n = pts.length;
    this.points = [];
    for (let i = 0; i < n; i += 1) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const per = Math.floor(TRACK_SAMPLES / n);
      for (let j = 0; j < per; j += 1) this.points.push(catmullRom(p0, p1, p2, p3, j / per));
    }
    // Cumulative distance along the centreline; length is the lap distance.
    this.cum = [0];
    for (let i = 1; i <= this.points.length; i += 1) {
      const a = this.points[i - 1];
      const b = this.points[i % this.points.length];
      this.cum.push(this.cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.length = this.cum[this.points.length];
    // World bounds, for the background and the minimap.
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const [x, y] of this.points) {
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    this.bounds = { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 };
  }

  /** Centreline point at distance s (wraps around the lap). */
  pointAt(s) {
    const wrapped = ((s % this.length) + this.length) % this.length;
    let lo = 0; let hi = this.cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= wrapped) lo = mid; else hi = mid;
    }
    const a = this.points[lo % this.points.length];
    const b = this.points[(lo + 1) % this.points.length];
    const seg = this.cum[lo + 1] - this.cum[lo];
    const t = seg === 0 ? 0 : (wrapped - this.cum[lo]) / seg;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  /** Heading (radians) of the centreline at distance s. */
  headingAt(s) {
    const a = this.pointAt(s - 6);
    const b = this.pointAt(s + 6);
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  /** Curvature ahead: how sharply the track bends between s and s + ahead. */
  curvatureAhead(s, ahead) {
    const h0 = this.headingAt(s);
    const h1 = this.headingAt(s + ahead);
    let d = h1 - h0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d / Math.max(1, ahead);
  }

  /**
   * Nearest centreline sample to (x, y) — a full scan every call. The track
   * folds back on itself (hairpin, S-curves), so a windowed search around a
   * stale hint can lock onto a parallel arm and never let go; 720 samples
   * is cheap enough to scan whole. Returns { s, dist, index } where dist is
   * signed: + means left of travel.
   */
  nearest(x, y) {
    const n = this.points.length;
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i += 1) {
      const p = this.points[i];
      const d2 = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    const p = this.points[best];
    const q = this.points[(best + 1) % n];
    const dx = q[0] - p[0]; const dy = q[1] - p[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / len2));
    const cx = p[0] + dx * t; const cy = p[1] + dy * t;
    const along = this.cum[best] + Math.hypot(dx, dy) * t;
    // Signed lateral distance: cross product of travel direction and offset.
    const segLen = Math.hypot(dx, dy) || 1;
    const signed = ((x - cx) * (-dy / segLen) + (y - cy) * (dx / segLen)) * -1;
    return { s: along, dist: signed, index: best, cx, cy };
  }

  /** Start/finish line: centreline point and heading at s = 0. */
  startPose() {
    const [x, y] = this.pointAt(0);
    return { x, y, heading: this.headingAt(0) };
  }
}
