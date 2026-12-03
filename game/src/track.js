// MONSOON CIRCUIT — a closed loop built from a Catmull-Rom spline through the
// control points in config.js. The track is sampled once into a dense centreline;
// everything else (cars, pads, corner names, the minimap) reads off that line.
import { TRACK, NITRO_PADS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const pts = TRACK.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < TRACK.samplesPerSegment; k += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, k / TRACK.samplesPerSegment));
    }
  }
  // Cumulative length and a tangent angle per sample.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const p = raw[i];
    const q = raw[(i + 1) % raw.length];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const seg = Math.hypot(dx, dy);
    samples.push({ x: p[0], y: p[1], angle: Math.atan2(dy, dx), s: total });
    total += seg;
  }
  // Curvature: how fast the tangent turns, per sample.
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[(i - 4 + samples.length) % samples.length].angle;
    const b = samples[(i + 4) % samples.length].angle;
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const ds = samples[(i + 4) % samples.length].s - samples[i].s;
    samples[i].curve = d / Math.max(1, Math.abs(ds) || 1);
  }
  return { samples, length: total };
}

// Pick the sharpest bend inside a screen region: that is where a corner name goes.
function sharpestIn(samples, test) {
  let best = null;
  let bestScore = -Infinity;
  for (const smp of samples) {
    if (!test(smp)) continue;
    const score = Math.abs(smp.curve);
    if (score > bestScore) { bestScore = score; best = smp; }
  }
  return best;
}

export function createTrack() {
  const { samples, length } = buildCentreline();
  const hairpin = sharpestIn(samples, (p) => p.x < 700);
  const typhoon = sharpestIn(samples, (p) => p.x > 2250);
  const flood = sharpestIn(samples, (p) => p.y < 720 && p.x > 900 && p.x < 1900);
  // The straight is the calmest stretch along the bottom edge.
  let straight = null;
  let calm = Infinity;
  for (const smp of samples) {
    if (smp.y < 1400) continue;
    const score = Math.abs(smp.curve);
    if (score < calm) { calm = score; straight = smp; }
  }
  const corners = [
    { name: 'MONSOON HAIRPIN', s: hairpin ? hairpin.s : length * 0.82 },
    { name: 'FLOOD S', s: flood ? flood.s : length * 0.5 },
    { name: 'TYPHOON LOOP', s: typhoon ? typhoon.s : length * 0.3 },
    { name: 'NITRO STRAIGHT', s: straight ? straight.s : 0 },
  ];
  const pads = NITRO_PADS.map((f) => ({ s: f * length, lit: 0 }));

  function pointAt(s) {
    const w = ((s % length) + length) % length;
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].s <= w) lo = mid; else hi = mid - 1;
    }
    const a = samples[lo];
    const b = samples[(lo + 1) % samples.length];
    const span = (b.s - a.s + length) % length || 1;
    const t = ((w - a.s + length) % length) / span;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: a.angle,
      curve: a.curve,
    };
  }

  function curveAt(s) {
    return pointAt(s).curve;
  }

  // World position of a car at (s, lat): centreline point plus the normal offset.
  function place(s, lat) {
    const p = pointAt(s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    return { x: p.x + nx * lat, y: p.y + ny * lat, angle: p.angle };
  }

  // Which named stretch of road is this distance on?
  function sectorAt(s) {
    const w = ((s % length) + length) % length;
    let best = corners[0];
    let bestD = Infinity;
    for (const c of corners) {
      let d = Math.abs(w - c.s);
      d = Math.min(d, length - d);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best.name;
  }

  return {
    length, samples, corners, pads, pointAt, curveAt, place, sectorAt,
    bounds: { minX: 380, minY: 420, maxX: 2620, maxY: 1620 },
  };
}
