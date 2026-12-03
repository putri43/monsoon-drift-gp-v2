// MONSOON DRIFT GP — the renderer. A wet floodlit night: diagonal rain over the whole
// frame, neon reflections on wet asphalt, headlight cones, exhaust fire, drift smoke.
// The camera stays tight on the player (zoom 1.6) so the track fills the frame, and
// the HUD reads like a broadcast: top bar, live minimap, bottom bar with drift charge.
import { VIEW, TRACK, KMH_PER_PX, LAPS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const ZOOM = 1.6;

function fmtTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function fmtMs(ms) {
  if (!ms) return '—';
  return fmtTime(ms / 1000);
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

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const rng = createRandom(20261203);

  // Keep scenery off the asphalt: a point is usable only when it is well clear of
  // every centreline sample.
  function clearOfRoad(x, y, margin) {
    for (const s of track.samples) {
      const dx = s.x - x;
      const dy = s.y - y;
      if (dx * dx + dy * dy < margin * margin) return false;
    }
    return true;
  }
  function scatter(count, x0, x1, y0, y1, margin) {
    const out = [];
    let guard = 0;
    while (out.length < count && guard < count * 40) {
      guard += 1;
      const x = rng.range(x0, x1);
      const y = rng.range(y0, y1);
      if (clearOfRoad(x, y, margin)) out.push({ x, y });
    }
    return out;
  }

  // Fixed scenery, built once: trees, puddles, floodlights, grandstand, skyline.
  const trees = scatter(46, 430, 2580, 450, 1600, 150).map((p) => ({ ...p, r: rng.range(14, 30) }));
  // West outfield, beside the hairpin — the camera's empty corner in the cover.
  const westTrees = scatter(18, 90, 330, 780, 1330, 60).map((p) => ({ ...p, r: rng.range(13, 26) }));
  trees.push(...westTrees);
  // Infield: a lake, a few blocks and trees fill the empty middle in wide shots.
  const lake = scatter(1, 1300, 1500, 950, 1100, 260)[0] || { x: 1400, y: 1020 };
  const infieldBlocks = scatter(3, 1000, 2300, 800, 1350, 240).map((p) => ({ ...p, w: rng.range(90, 130), h: rng.range(110, 150) }));
  const infieldTrees = scatter(14, 900, 2400, 800, 1400, 170).map((p) => ({ ...p, r: rng.range(13, 26) }));
  trees.push(...infieldTrees);
  const puddles = scatter(26, 460, 2560, 480, 1580, 130).map((p) => ({ ...p, rx: rng.range(26, 70), ry: rng.range(12, 26) }));
  const outfieldBlocks = [
    { x: 150, y: 860, w: 110, h: 150 }, { x: 230, y: 1150, w: 90, h: 120 },
    { x: 120, y: 1330, w: 130, h: 110 }, { x: 2430, y: 480, w: 120, h: 140 },
    { x: 2500, y: 1420, w: 110, h: 130 },
  ];
  const fanTents = [];
  for (let i = 0; i < 5; i += 1) {
    fanTents.push({ x: 170 + i * 36, y: 800 + (i % 2) * 26, c: ['#f472b6', '#38bdf8', '#facc15', '#fb923c', '#34d399'][i] });
  }
  const crowd = [];
  for (let i = 0; i < 260; i += 1) {
    crowd.push({ x: rng.range(0, 1), y: rng.range(0, 1), c: rng.pick(['#f472b6', '#facc15', '#38bdf8', '#f8fafc', '#fb923c']) });
  }

  function toScreen(cam, x, y) {
    return { x: (x - cam.x) * cam.zoom + VIEW.width / 2, y: (y - cam.y) * cam.zoom + VIEW.height / 2 };
  }

  function drawRoad(track, cam) {
    const { samples } = track;
    const hw = TRACK.halfWidth;
    // Asphalt ribbon: left edge forward, right edge back.
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const p = samples[i];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const s = toScreen(cam, p.x + nx * hw, p.y + ny * hw);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    for (let i = samples.length - 1; i >= 0; i -= 1) {
      const p = samples[i];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const s = toScreen(cam, p.x - nx * hw, p.y - ny * hw);
      ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.fillStyle = '#222d42';
    ctx.fill();
    // Wet sheen down the middle.
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const s = toScreen(cam, samples[i].x, samples[i].y);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(120,150,200,0.20)';
    ctx.lineWidth = 46 * cam.zoom;
    ctx.stroke();
    // Cyan edge glow.
    for (const side of [1, -1]) {
      ctx.beginPath();
      for (let i = 0; i < samples.length; i += 1) {
        const p = samples[i];
        const nx = -Math.sin(p.angle);
        const ny = Math.cos(p.angle);
        const s = toScreen(cam, p.x + nx * hw * side, p.y + ny * hw * side);
        if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(34,211,238,0.75)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    // Dashed centre line.
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const s = toScreen(cam, samples[i].x, samples[i].y);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = 'rgba(226,232,240,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white curbs on the sharp bends.
    for (let i = 0; i < samples.length; i += 6) {
      const p = samples[i];
      if (Math.abs(p.curve) < 0.0011) continue;
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const side = p.curve > 0 ? 1 : -1;
      const a = toScreen(cam, p.x + nx * hw * side, p.y + ny * hw * side);
      const b = toScreen(cam, samples[(i + 6) % samples.length].x + -Math.sin(samples[(i + 6) % samples.length].angle) * hw * side, samples[(i + 6) % samples.length].y + Math.cos(samples[(i + 6) % samples.length].angle) * hw * side);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = (Math.floor(i / 6) % 2 === 0) ? '#ef4444' : '#f8fafc';
      ctx.lineWidth = 7;
      ctx.stroke();
    }
    // Start/finish chequers at s = 0, laid along the road.
    const f = track.pointAt(0);
    const fs = toScreen(cam, f.x, f.y);
    ctx.save();
    ctx.translate(fs.x, fs.y);
    ctx.rotate(f.angle);
    for (let r = -3; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect((c * 8 - 16) * cam.zoom, (r * 22 - 11) * cam.zoom, 8 * cam.zoom, 22 * cam.zoom);
      }
    }
    ctx.restore();
    // Corner names painted on the asphalt.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const corner of track.corners) {
      const p = track.pointAt(corner.s);
      const s = toScreen(cam, p.x, p.y);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(p.angle);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(226,232,240,0.85)';
      ctx.fillText(corner.name, 0, 0);
      ctx.restore();
    }
    // "DRIFT +BOOST" on the road just before the hairpin apex, like the winners do.
    const hair = track.corners.find((c) => c.name === 'MONSOON HAIRPIN');
    if (hair) {
      const p = track.pointAt(hair.s - 260);
      const s = toScreen(cam, p.x, p.y);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(p.angle);
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(244,114,182,0.95)';
      ctx.fillText('DRIFT +BOOST', 0, -52);
      ctx.restore();
    }
    // Nitro pads: glowing cyan slabs on the racing line.
    for (const pad of track.pads) {
      const p = track.pointAt(pad.s);
      const glow = 0.55 + pad.lit * 0.45;
      const s = toScreen(cam, p.x, p.y);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = `rgba(34,211,238,${0.35 * glow + 0.25})`;
      roundRect(ctx, -44, -58, 88, 116, 10);
      ctx.fill();
      ctx.strokeStyle = `rgba(165,243,252,${glow})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = `rgba(207,250,254,${glow})`;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NITRO', 0, -38);
      ctx.fillText('>>>', 0, 44);
      ctx.restore();
    }
  }

  function drawCar(car, cam, isPlayer) {
    const pose = { x: car.x, y: car.y };
    const s = toScreen(cam, pose.x, pose.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(car.heading);
    const z = cam.zoom;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 26 * z * 0.6, 13 * z * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Headlight cones (additive).
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(24 * z * 0.6, 0, 4, 24 * z * 0.6, 0, 120 * z * 0.6);
    grad.addColorStop(0, 'rgba(255,240,180,0.28)');
    grad.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(22 * z * 0.6, -8 * z * 0.6);
    ctx.lineTo(120 * z * 0.6, -42 * z * 0.6);
    ctx.lineTo(120 * z * 0.6, 42 * z * 0.6);
    ctx.lineTo(22 * z * 0.6, 8 * z * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // Body.
    ctx.fillStyle = car.def.color;
    roundRect(ctx, -24 * z * 0.6, -12 * z * 0.6, 48 * z * 0.6, 24 * z * 0.6, 7);
    ctx.fill();
    ctx.strokeStyle = car.def.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Roof + windshield.
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    roundRect(ctx, -8 * z * 0.6, -9 * z * 0.6, 16 * z * 0.6, 18 * z * 0.6, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(186,230,253,0.9)';
    ctx.fillRect(8 * z * 0.6, -9 * z * 0.6, 5 * z * 0.6, 18 * z * 0.6);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(11 * z * 0.6)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.def.number), 0, 0);
    // Headlights and taillights.
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(22 * z * 0.6, -9 * z * 0.6, 3, 3);
    ctx.fillRect(22 * z * 0.6, 6 * z * 0.6, 3, 3);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-25 * z * 0.6, -9 * z * 0.6, 3, 3);
    ctx.fillRect(-25 * z * 0.6, 6 * z * 0.6, 3, 3);
    ctx.restore();
    // Name above the car.
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(2,6,23,0.9)';
    ctx.strokeText(car.def.name, s.x, s.y - 26 * z * 0.6);
    ctx.fillStyle = isPlayer ? '#67e8f9' : '#e2e8f0';
    ctx.fillText(car.def.name, s.x, s.y - 26 * z * 0.6);
    if (isPlayer) {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 44 * z * 0.6);
      ctx.lineTo(s.x - 7, s.y - 54 * z * 0.6);
      ctx.lineTo(s.x + 7, s.y - 54 * z * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawParticles(state, cam) {
    for (const p of state.particles) {
      const s = toScreen(cam, p.x, p.y);
      if (s.x < -60 || s.x > VIEW.width + 60 || s.y < -60 || s.y > VIEW.height + 60) continue;
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(203,213,225,${0.32 * a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, p.size * cam.zoom * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spray') {
        ctx.fillStyle = `rgba(186,230,253,${0.55 * a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'flame') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(251,146,60,${0.85 * a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, p.size * cam.zoom * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'spark') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(165,243,252,${0.9 * a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  function drawRain(time) {
    ctx.strokeStyle = 'rgba(170,195,255,0.30)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 130; i += 1) {
      const bx = (i * 97.31) % (VIEW.width + 120);
      const by = (i * 57.77) % (VIEW.height + 120);
      const y = ((by + time * 900) % (VIEW.height + 120)) - 60;
      const x = ((bx - time * 260) % (VIEW.width + 120) + VIEW.width + 120) % (VIEW.width + 120) - 60;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 15, y + 36);
    }
    ctx.stroke();
    // Splash rings on the wet asphalt.
    ctx.strokeStyle = 'rgba(186,230,253,0.25)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 22; i += 1) {
      const x = (i * 173.3) % VIEW.width;
      const y = (i * 229.7) % VIEW.height;
      const r = ((time * 26 + i * 7) % 16) + 2;
      ctx.globalAlpha = 0.3 * (1 - r / 18);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(track, state) {
    const x0 = 1046;
    const y0 = 70;
    const w = 220;
    const h = 122;
    ctx.fillStyle = 'rgba(6,10,20,0.82)';
    roundRect(ctx, x0, y0, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('MONSOON CIRCUIT', x0 + 10, y0 + 8);
    const b = track.bounds;
    const sx = (w - 24) / (b.maxX - b.minX);
    const sy = (h - 34) / (b.maxY - b.minY);
    const sc = Math.min(sx, sy);
    const ox = x0 + 12 + ((w - 24) - (b.maxX - b.minX) * sc) / 2;
    const oy = y0 + 26 + ((h - 34) - (b.maxY - b.minY) * sc) / 2;
    ctx.beginPath();
    for (let i = 0; i < track.samples.length; i += 1) {
      const px = ox + (track.samples[i].x - b.minX) * sc;
      const py = oy + (track.samples[i].y - b.minY) * sc;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(34,211,238,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const car of state.cars) {
      const pose = track.place(car.s, car.lat);
      const px = ox + (pose.x - b.minX) * sc;
      const py = oy + (pose.y - b.minY) * sc;
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(px, py, car.def.player ? 5 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(2,6,23,0.9)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawHud(track, state, best) {
    const player = state.cars[0];
    const kmh = Math.round(player.speed * KMH_PER_PX);
    // Top bar.
    ctx.fillStyle = 'rgba(6,10,20,0.85)';
    ctx.fillRect(0, 0, VIEW.width, 58);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('MONSOON DRIFT GP', 16, 26);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('MONSOON CIRCUIT  ·  NIGHT RAIN', 16, 45);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 560, 25);
    ctx.fillStyle = player.position === 1 ? '#4ade80' : '#facc15';
    ctx.fillText(`POS ${player.position || 1}/6`, 660, 25);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`TIME ${fmtTime(state.time)}`, 790, 25);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('DRIFT TO CHARGE  ·  SHIFT TO SPEND', 675, 45);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${kmh} km/h`, 1264, 30);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`BEST ${fmtMs(best)}`, 1264, 48);
    // Boost meter under the speed.
    const bw = 150;
    ctx.fillStyle = 'rgba(148,163,184,0.35)';
    roundRect(ctx, 1264 - bw, 52, bw, 0, 0);
    ctx.fillStyle = 'rgba(148,163,184,0.4)';
    ctx.fillRect(1264 - bw, 52, bw, 5);
    ctx.fillStyle = player.boosting ? '#fbbf24' : '#22d3ee';
    ctx.fillRect(1264 - bw, 52, bw * (player.boost / 100), 5);
    // Bottom bar: big speed, drift charge, tip.
    ctx.fillStyle = 'rgba(6,10,20,0.88)';
    ctx.fillRect(0, 642, VIEW.width, 78);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(kmh), 18, 696);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('km/h', 18 + ctx.measureText(String(kmh)).width + 8, 696);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#67e8f9';
    ctx.fillText('DRIFT CHARGE', 250, 664);
    ctx.fillStyle = 'rgba(148,163,184,0.35)';
    ctx.fillRect(250, 672, 420, 12);
    const charge = player.drift > 0 ? player.drift : player.boost / 100;
    ctx.fillStyle = player.boosting ? '#fbbf24' : '#22d3ee';
    ctx.fillRect(250, 672, 420 * charge, 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(state.tip, 250, 708);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px system-ui, sans-serif';
    const gapCar = state.cars.find((c) => c.position === (player.position || 1) - 1);
    const gap = gapCar ? `+${Math.max(0, (gapCar.progress - player.progress) / 60).toFixed(1)}s` : 'LEADER';
    ctx.fillText(`P${player.position || 1}/6  ${gap}`, 1262, 678);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('ARROWS drive  ·  SHIFT boost  ·  P pause', 1262, 700);
  }

  function drawWorld(state, track, cam) {
    // Night sky base.
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#0a1120');
    sky.addColorStop(0.6, '#0d1526');
    sky.addColorStop(1, '#0b1220');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Skyline blocks at the world edges.
    ctx.fillStyle = '#0f1a30';
    for (let i = 0; i < 10; i += 1) {
      const bx = 420 + i * 230;
      const bh = 60 + ((i * 53) % 90);
      const s = toScreen(cam, bx, 430);
      ctx.fillRect(s.x, s.y - bh * cam.zoom, 120 * cam.zoom, bh * cam.zoom);
      ctx.fillStyle = 'rgba(253,230,138,0.5)';
      for (let wnd = 0; wnd < 6; wnd += 1) {
        ctx.fillRect(s.x + 12 * cam.zoom + wnd * 18 * cam.zoom, s.y - bh * cam.zoom + 14 * cam.zoom, 6, 8);
      }
      ctx.fillStyle = '#0f1a30';
    }
    // Outfield blocks with lit windows (west of the hairpin, east edge, south edge).
    for (const b of outfieldBlocks) {
      const s = toScreen(cam, b.x, b.y);
      ctx.fillStyle = '#101b31';
      ctx.fillRect(s.x, s.y, b.w * cam.zoom, b.h * cam.zoom);
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(s.x, s.y, b.w * cam.zoom, b.h * cam.zoom);
      ctx.fillStyle = 'rgba(253,230,138,0.55)';
      for (let wy = 0; wy < 4; wy += 1) {
        for (let wx = 0; wx < 4; wx += 1) {
          if ((wx * 7 + wy * 3) % 3 === 0) continue;
          ctx.fillRect(s.x + (10 + wx * 22) * cam.zoom, s.y + (12 + wy * 26) * cam.zoom, 8 * cam.zoom, 10 * cam.zoom);
        }
      }
    }
    // Fan zone beside the hairpin: tents, crowd dots, string lights.
    for (const tent of fanTents) {
      const s = toScreen(cam, tent.x, tent.y);
      ctx.fillStyle = tent.c;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 16 * cam.zoom);
      ctx.lineTo(s.x - 18 * cam.zoom, s.y + 10 * cam.zoom);
      ctx.lineTo(s.x + 18 * cam.zoom, s.y + 10 * cam.zoom);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 60; i += 1) {
      const s = toScreen(cam, 150 + (i * 37) % 190, 860 + (i * 53) % 100);
      ctx.fillStyle = ['#f472b6', '#facc15', '#38bdf8', '#f8fafc'][i % 4];
      ctx.fillRect(s.x, s.y, 3, 3);
    }
    ctx.strokeStyle = 'rgba(253,230,138,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 10; i += 1) {
      const s = toScreen(cam, 160 + i * 18, 780 + Math.sin(i * 0.9) * 8);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.stroke();
    // Infield lake and blocks.
    const lk = toScreen(cam, lake.x, lake.y);
    ctx.fillStyle = 'rgba(30,64,175,0.35)';
    ctx.beginPath();
    ctx.ellipse(lk.x, lk.y, 150 * cam.zoom, 80 * cam.zoom, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(147,197,253,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const b of infieldBlocks) {
      const s = toScreen(cam, b.x, b.y);
      ctx.fillStyle = '#101b31';
      ctx.fillRect(s.x, s.y, b.w * cam.zoom, b.h * cam.zoom);
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(s.x, s.y, b.w * cam.zoom, b.h * cam.zoom);
      ctx.fillStyle = 'rgba(253,230,138,0.55)';
      for (let wy = 0; wy < 4; wy += 1) {
        for (let wx = 0; wx < 4; wx += 1) {
          if ((wx * 7 + wy * 3) % 3 === 0) continue;
          ctx.fillRect(s.x + (10 + wx * 22) * cam.zoom, s.y + (12 + wy * 26) * cam.zoom, 8 * cam.zoom, 10 * cam.zoom);
        }
      }
    }
    // Puddles catch the neon.
    for (const p of puddles) {
      const s = toScreen(cam, p.x, p.y);
      ctx.fillStyle = 'rgba(56,89,199,0.20)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, p.rx * cam.zoom, p.ry * cam.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(147,197,253,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Grandstand along the main straight (crowd dots).
    ctx.fillStyle = '#111c33';
    const g0 = toScreen(cam, 650, 1330);
    const g1 = toScreen(cam, 2100, 1420);
    ctx.save();
    ctx.translate((g0.x + g1.x) / 2, (g0.y + g1.y) / 2);
    ctx.rotate(Math.atan2(g1.y - g0.y, g1.x - g0.x));
    ctx.fillRect(-(g1.x - g0.x) / 2, -14 * cam.zoom, (g1.x - g0.x), 26 * cam.zoom);
    for (const dot of crowd) {
      ctx.fillStyle = dot.c;
      ctx.fillRect(-(g1.x - g0.x) / 2 + dot.x * (g1.x - g0.x), -12 * cam.zoom + dot.y * 20 * cam.zoom, 3, 3);
    }
    ctx.restore();
    // Trees: dark silhouettes with a wet rim.
    for (const t of trees) {
      const s = toScreen(cam, t.x, t.y);
      ctx.fillStyle = '#0c1f16';
      ctx.beginPath();
      ctx.arc(s.x, s.y, t.r * cam.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,211,153,0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Floodlight glow on the asphalt.
    for (let i = 0; i < 6; i += 1) {
      const p = track.pointAt(track.length * (0.1 + i * 0.16));
      const s = toScreen(cam, p.x, p.y);
      const grad = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, 260 * cam.zoom);
      grad.addColorStop(0, 'rgba(190,220,255,0.10)');
      grad.addColorStop(1, 'rgba(190,220,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 260 * cam.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    drawRoad(track, cam);
    drawParticles(state, cam);
    // Cars, back to front.
    const order = [...state.cars].sort((a, b) => a.progress - b.progress);
    for (const car of order) {
      const pose = track.place(car.s, car.lat);
      drawCar({ ...car, x: pose.x, y: pose.y }, cam, car.def.player);
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(4,8,18,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('MONSOON DRIFT GP', VIEW.width / 2, 240);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Three laps of a floodlit night street circuit in monsoon rain.', VIEW.width / 2, 290);
    ctx.fillText('Slide through wet corners to charge BOOST — Shift spends it as fire.', VIEW.width / 2, 322);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER to race', VIEW.width / 2, 400);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('ARROWS drive  ·  SHIFT boost  ·  P pause  ·  6 cars  ·  3 laps', VIEW.width / 2, 440);
    ctx.fillText(`BEST  ${fmtMs(best)}`, VIEW.width / 2, 472);
  }

  function drawCountdown(state) {
    const on = state.countdown > 2.2 ? 1 : state.countdown > 1.2 ? 2 : state.countdown > 0.2 ? 3 : 0;
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < on ? '#ef4444' : '#334155';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 50 + i * 50, 300, 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(on === 0 ? 'GO!' : 'LIGHTS OUT — GET READY', VIEW.width / 2, 360);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(4,8,18,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const player = state.cars[0];
    ctx.textAlign = 'center';
    ctx.fillStyle = player.position === 1 ? '#4ade80' : '#f8fafc';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`FINISHED ${player.position || 1}/6`, VIEW.width / 2, 130);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`Your time  ${fmtMs(player.finishMs)}   ·   Best  ${fmtMs(best)}`, VIEW.width / 2, 165);
    // Results table.
    ctx.font = 'bold 19px system-ui, sans-serif';
    const rows = state.results.length ? state.results : [...state.cars].sort((a, b) => b.progress - a.progress);
    rows.forEach((car, i) => {
      const y = 220 + i * 46;
      ctx.textAlign = 'left';
      ctx.fillStyle = car.def.player ? '#67e8f9' : '#e2e8f0';
      ctx.fillText(`${i + 1}.  #${car.def.number}  ${car.def.name}`, 470, y);
      ctx.textAlign = 'right';
      ctx.fillText(fmtMs(car.finishMs), 810, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press ENTER to race again', VIEW.width / 2, 540);
  }

  function draw(state, track, screen, best) {
    const player = state.cars[0];
    const pose = track.place(player.s, player.lat);
    const look = 0.32 * player.speed;
    const cam = {
      x: pose.x + Math.cos(player.heading || pose.angle) * look,
      y: pose.y + Math.sin(player.heading || pose.angle) * look,
      zoom: player.boosting ? ZOOM * 0.92 : ZOOM,
    };
    cam.x = Math.max(track.bounds.minX, Math.min(track.bounds.maxX, cam.x));
    cam.y = Math.max(track.bounds.minY, Math.min(track.bounds.maxY, cam.y));
    drawWorld(state, track, cam);
    drawRain(state.time);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
    } else if (screen === SCREEN_COUNTDOWN) {
      drawCountdown(state);
      drawHud(track, state, best);
    } else if (screen === SCREEN_OVER) {
      drawOver(state, best);
    } else {
      drawHud(track, state, best);
    }
    if (screen === SCREEN_PLAY) drawMinimap(track, state);
    else if (screen === SCREEN_COUNTDOWN) drawMinimap(track, state);
  }

  return { draw };
}
