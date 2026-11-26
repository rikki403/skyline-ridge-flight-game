// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. A pseudo-3D chase view: the camera sits just behind
// and above the plane and looks down the course, so the ridge, the runway and
// the rings ahead are projected with perspective, near over far.
import { ALT, CORRIDOR, DRAW_DISTANCE, FIELD, FONT, LIVES, PALETTE, RING_RADIUS, RUNWAY, SEGMENT, SPEED } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const FOCAL = 620;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function project(cam, x, y, z) {
    const dz = z - cam.z;
    if (dz < 4) return null;
    const scale = FOCAL / dz;
    return {
      x: FIELD.width / 2 + (x - cam.x) * scale,
      y: FIELD.horizonY + (cam.y - y) * scale,
      scale,
      dz,
    };
  }

  function ridgeLine(seedBase, baseY, amp, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, FIELD.height);
    for (let sx = 0; sx <= FIELD.width; sx += 32) {
      const t = sx / FIELD.width;
      const y = baseY
        + Math.sin(t * 9.1 + seedBase) * amp
        + Math.sin(t * 23.7 + seedBase * 2.3) * amp * 0.45
        + Math.sin(t * 41.3 + seedBase * 0.7) * amp * 0.2;
      context.lineTo(sx, y);
    }
    context.lineTo(FIELD.width, FIELD.height);
    context.closePath();
    context.fill();
  }

  function drawSky(state, cam) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.horizonY + 40);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.horizonY + 40);
    // Sun, upper right, with a soft halo.
    const sunX = 1030 - state.plane.heading * 120;
    const sunY = 92;
    const halo = context.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
    halo.addColorStop(0, PALETTE.sunCore);
    halo.addColorStop(0.35, PALETTE.sun);
    halo.addColorStop(1, 'rgba(255,243,196,0)');
    context.fillStyle = halo;
    context.fillRect(sunX - 95, sunY - 95, 190, 190);
    context.fillStyle = PALETTE.sunCore;
    context.beginPath();
    context.arc(sunX, sunY, 26, 0, Math.PI * 2);
    context.fill();
    // Distant ridges, drifting with the heading so turning feels real.
    const drift = state.plane.heading * 260;
    context.save();
    context.translate(-drift * 0.4, 0);
    ridgeLine(1.7, 268, 34, PALETTE.mountainFar);
    context.restore();
    context.save();
    context.translate(-drift * 0.8, 0);
    ridgeLine(4.2, 292, 26, PALETTE.mountainNear);
    context.restore();
  }

  function terrainColor(ground, segIndex, x) {
    if (ground < 0 && x < -52) return PALETTE.water;
    if (ground > 22) return segIndex % 2 ? PALETTE.rockA : PALETTE.rockB;
    if (x < -52 && ground < 2) return PALETTE.sand;
    if (segIndex % 6 === 3) return segIndex % 2 ? PALETTE.fieldA : PALETTE.fieldB;
    return segIndex % 2 ? PALETTE.grassA : PALETTE.grassB;
  }

  function drawTerrain(state, cam) {
    const ground = state.ground;
    const camZ = cam.z;
    // Far to near so near strips paint over far ones. Segments closer than
    // ~120 units project enormous and their edges slice across the sky, and
    // the ground that close is below the screen bottom anyway.
    const far = Math.floor((camZ + DRAW_DISTANCE) / SEGMENT);
    const near = Math.floor((camZ + 120) / SEGMENT);
    for (let s = far; s > near; s -= 1) {
      const z0 = s * SEGMENT;
      const z1 = z0 + SEGMENT;
      const half = 260;
      const a0 = project(cam, cam.x - half, ground(cam.x - half, z0), z0);
      const b0 = project(cam, cam.x + half, ground(cam.x + half, z0), z0);
      const a1 = project(cam, cam.x - half, ground(cam.x - half, z1), z1);
      const b1 = project(cam, cam.x + half, ground(cam.x + half, z1), z1);
      if (!a0 || !b0 || !a1 || !b1) continue;
      const midGround = ground(cam.x, z0);
      context.fillStyle = terrainColor(midGround, s, cam.x);
      context.beginPath();
      context.moveTo(a0.x, a0.y);
      context.lineTo(b0.x, b0.y);
      context.lineTo(b1.x, b1.y);
      context.lineTo(a1.x, a1.y);
      context.closePath();
      context.fill();
      // The runway: a grey strip with white edges and a dashed centre line.
      if (z0 >= RUNWAY.start - SEGMENT && z1 <= RUNWAY.end + SEGMENT) {
        const r0l = project(cam, -13, 5.2, z0);
        const r0r = project(cam, 13, 5.2, z0);
        const r1l = project(cam, -13, 5.2, z1);
        const r1r = project(cam, 13, 5.2, z1);
        if (r0l && r0r && r1l && r1r) {
          context.fillStyle = PALETTE.runway;
          context.beginPath();
          context.moveTo(r0l.x, r0l.y); context.lineTo(r0r.x, r0r.y);
          context.lineTo(r1r.x, r1r.y); context.lineTo(r1l.x, r1l.y);
          context.closePath(); context.fill();
          context.strokeStyle = PALETTE.runwayEdge;
          context.lineWidth = Math.max(1, 2.4 * r0l.scale);
          context.beginPath();
          context.moveTo(r0l.x, r0l.y); context.lineTo(r1l.x, r1l.y);
          context.moveTo(r0r.x, r0r.y); context.lineTo(r1r.x, r1r.y);
          context.stroke();
          if (s % 2 === 0) {
            const c0 = project(cam, 0, 5.2, z0);
            const c1 = project(cam, 0, 5.2, z1);
            if (c0 && c1) {
              context.strokeStyle = PALETTE.runwayLine;
              context.lineWidth = Math.max(1, 3 * c0.scale);
              context.beginPath();
              context.moveTo(c0.x, c0.y); context.lineTo(c1.x, c1.y);
              context.stroke();
            }
          }
        }
      }
    }
  }

  function drawClouds(state, cam) {
    context.fillStyle = PALETTE.cloud;
    for (const c of state.clouds) {
      const p = project(cam, c.x, c.y, c.z);
      if (!p || p.dz > DRAW_DISTANCE || p.dz < 80) continue;
      const alpha = Math.max(0.25, Math.min(0.9, 700 / p.dz));
      context.globalAlpha = alpha;
      const w = Math.min(280, c.s * p.scale * 1.2);
      const h = w * 0.42;
      context.beginPath();
      context.ellipse(p.x, p.y, w, h, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(p.x - w * 0.4, p.y + h * 0.15, w * 0.55, h * 0.7, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(p.x + w * 0.42, p.y + h * 0.18, w * 0.5, h * 0.65, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawRings(state, cam) {
    const sorted = [...state.rings].sort((a, b) => b.z - a.z);
    for (const r of sorted) {
      const p = project(cam, r.x, r.y, r.z);
      if (!p || p.dz > DRAW_DISTANCE) continue;
      const radius = RING_RADIUS * p.scale;
      if (radius < 2) continue;
      context.save();
      context.globalAlpha = Math.max(0.35, Math.min(1, 900 / p.dz));
      context.strokeStyle = r.hit ? PALETTE.ringDone : PALETTE.ring;
      context.lineWidth = Math.max(2, radius * 0.16);
      context.shadowColor = r.hit ? PALETTE.ringDone : PALETTE.ringGlow;
      context.shadowBlur = 18;
      context.beginPath();
      context.arc(p.x, p.y, radius, 0, Math.PI * 2);
      context.stroke();
      context.shadowBlur = 0;
      context.fillStyle = r.hit ? PALETTE.ringDone : PALETTE.ring;
      context.font = `${Math.max(11, radius * 0.42)}px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(r.hit ? '✓' : '◯', p.x, p.y);
      context.restore();
    }
  }

  function drawBalloons(state, cam) {
    for (const b of state.balloons) {
      const bobY = b.y + Math.sin(state.elapsed * 0.7 + b.bob) * 4;
      const p = project(cam, b.x, bobY, b.z);
      if (!p || p.dz > DRAW_DISTANCE || p.dz < 20) continue;
      const r = 11 * p.scale;
      if (r < 2) continue;
      const hue = Math.floor(b.hue * 360);
      context.fillStyle = `hsl(${hue}, 72%, 55%)`;
      context.beginPath();
      context.arc(p.x, p.y, r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#5a3a22';
      context.fillRect(p.x - r * 0.28, p.y + r * 1.05, r * 0.56, r * 0.5);
      context.strokeStyle = 'rgba(0,0,0,0.35)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(p.x - r * 0.5, p.y + r * 0.7);
      context.lineTo(p.x - r * 0.28, p.y + r * 1.05);
      context.moveTo(p.x + r * 0.5, p.y + r * 0.7);
      context.lineTo(p.x + r * 0.28, p.y + r * 1.05);
      context.stroke();
    }
  }

  function drawPlane(state) {
    const plane = state.plane;
    const cx = FIELD.width / 2 + plane.bank * 60;
    const cy = 566;
    context.save();
    context.translate(cx, cy);
    context.rotate(plane.bank * 0.55);
    const s = 1.05;
    // Exhaust glow when boosting.
    if (plane.boost) {
      context.fillStyle = PALETTE.exhaust;
      context.beginPath();
      context.moveTo(-14 * s, 44 * s);
      context.lineTo(0, 78 * s);
      context.lineTo(14 * s, 44 * s);
      context.closePath();
      context.fill();
    }
    // Main wings (chase view: we see the plane from behind and slightly above).
    context.fillStyle = PALETTE.planeWing;
    context.beginPath();
    context.moveTo(-16 * s, 6 * s);
    context.lineTo(-118 * s, 34 * s);
    context.lineTo(-112 * s, 46 * s);
    context.lineTo(-14 * s, 26 * s);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(16 * s, 6 * s);
    context.lineTo(118 * s, 34 * s);
    context.lineTo(112 * s, 46 * s);
    context.lineTo(14 * s, 26 * s);
    context.closePath();
    context.fill();
    // Red wingtips.
    context.fillStyle = PALETTE.planeAccent;
    context.beginPath();
    context.moveTo(-118 * s, 34 * s); context.lineTo(-96 * s, 30 * s);
    context.lineTo(-92 * s, 42 * s); context.lineTo(-112 * s, 46 * s);
    context.closePath(); context.fill();
    context.beginPath();
    context.moveTo(118 * s, 34 * s); context.lineTo(96 * s, 30 * s);
    context.lineTo(92 * s, 42 * s); context.lineTo(112 * s, 46 * s);
    context.closePath(); context.fill();
    // Tailplane.
    context.fillStyle = PALETTE.planeWing;
    context.beginPath();
    context.moveTo(-12 * s, 34 * s); context.lineTo(-46 * s, 48 * s);
    context.lineTo(-42 * s, 56 * s); context.lineTo(-10 * s, 44 * s);
    context.closePath(); context.fill();
    context.beginPath();
    context.moveTo(12 * s, 34 * s); context.lineTo(46 * s, 48 * s);
    context.lineTo(42 * s, 56 * s); context.lineTo(10 * s, 44 * s);
    context.closePath(); context.fill();
    // Fuselage, tapering to the nose.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.moveTo(-15 * s, 52 * s);
    context.lineTo(-11 * s, -52 * s);
    context.lineTo(0, -72 * s);
    context.lineTo(11 * s, -52 * s);
    context.lineTo(15 * s, 52 * s);
    context.closePath();
    context.fill();
    // Canopy.
    context.fillStyle = PALETTE.planeGlass;
    context.beginPath();
    context.ellipse(0, -28 * s, 8 * s, 20 * s, 0, 0, Math.PI * 2);
    context.fill();
    // Red cheatline.
    context.fillStyle = PALETTE.planeAccent;
    context.fillRect(-11 * s, 8 * s, 22 * s, 5 * s);
    context.restore();
  }

  function gauge(cx, cy, r, label, value, max, unit) {
    context.save();
    context.translate(cx, cy);
    context.fillStyle = PALETTE.hudBg;
    context.beginPath(); context.arc(0, 0, r, 0, Math.PI * 2); context.fill();
    context.strokeStyle = PALETTE.hudLine;
    context.lineWidth = 2;
    context.beginPath(); context.arc(0, 0, r, 0, Math.PI * 2); context.stroke();
    // Lit tick ring.
    context.strokeStyle = 'rgba(89,214,255,0.5)';
    context.lineWidth = 1;
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      context.beginPath();
      context.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
      context.lineTo(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2));
      context.stroke();
    }
    const frac = Math.max(0, Math.min(1, value / max));
    const angle = -Math.PI * 0.75 + frac * Math.PI * 1.5;
    context.strokeStyle = PALETTE.hudAmber;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(Math.cos(angle) * (r - 10), Math.sin(angle) * (r - 10));
    context.stroke();
    context.fillStyle = PALETTE.hudText;
    context.font = `bold 20px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(Math.round(value)), 0, 2);
    context.font = `11px ${FONT}`;
    context.fillStyle = PALETTE.hudAmber;
    context.fillText(label, 0, r - 16);
    context.fillStyle = '#9fb6c6';
    context.font = `10px ${FONT}`;
    context.fillText(unit, 0, -r + 15);
    context.restore();
  }

  function drawHud(world, best) {
    const state = world.state;
    const plane = state.plane;
    const altFt = Math.round(plane.y * 10);
    const spdKts = Math.round(plane.speed * 1.55);
    const hdg = Math.round(((plane.heading * 57.2958) % 360 + 360) % 360);
    // Top bar.
    context.fillStyle = PALETTE.hudBg;
    context.fillRect(0, 0, FIELD.width, 62);
    context.strokeStyle = 'rgba(89,214,255,0.45)';
    context.lineWidth = 1;
    context.beginPath(); context.moveTo(0, 62); context.lineTo(FIELD.width, 62); context.stroke();
    context.textBaseline = 'alphabetic';
    text(`ALT ${altFt} FT`, 24, 40, 24, PALETTE.hudText, 'left');
    text(`SPD ${spdKts} KT`, 250, 40, 24, PALETTE.hudText, 'left');
    text(`HDG ${String(hdg).padStart(3, '0')}°`, 440, 40, 24, PALETTE.hudText, 'left');
    // Compass strip.
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (let i = -1; i <= 1; i += 1) {
      const deg = ((Math.round(hdg / 45) + i) % 8 + 8) % 8;
      const x = 660 + i * 44 - ((hdg % 45) / 45) * 44;
      text(dirs[deg], x, 40, 15, i === 0 ? PALETTE.hudAmber : '#9fb6c6', 'center');
    }
    text(`SCORE ${Math.floor(state.score)}`, 860, 40, 26, PALETTE.hudText, 'left');
    text(`◉ ${state.ringsHit}/${state.ringsTotal}`, 1060, 40, 26, PALETTE.hudGreen, 'left');
    // Lives as little planes.
    for (let i = 0; i < LIVES; i += 1) {
      context.fillStyle = i < state.lives ? PALETTE.hudAmber : 'rgba(255,255,255,0.18)';
      const x = 1210 + i * 22;
      context.beginPath();
      context.moveTo(x, 26); context.lineTo(x + 5, 40); context.lineTo(x, 36);
      context.lineTo(x - 5, 40); context.closePath(); context.fill();
    }
    // Artificial horizon, bottom left.
    const hx = 92; const hy = 618; const hr = 52;
    context.save();
    context.translate(hx, hy);
    context.beginPath(); context.arc(0, 0, hr, 0, Math.PI * 2); context.clip();
    context.rotate(-plane.bank * 0.55);
    context.fillStyle = '#2f7fc4';
    context.fillRect(-hr, -hr + plane.pitch * 60, hr * 2, hr);
    context.fillStyle = '#8a6b46';
    context.fillRect(-hr, plane.pitch * 60, hr * 2, hr);
    context.fillStyle = PALETTE.hudText;
    context.fillRect(-hr, plane.pitch * 60 - 1, hr * 2, 2);
    context.restore();
    context.strokeStyle = PALETTE.hudLine;
    context.lineWidth = 2;
    context.beginPath(); context.arc(hx, hy, hr, 0, Math.PI * 2); context.stroke();
    context.fillStyle = PALETTE.hudAmber;
    context.beginPath();
    context.moveTo(hx - 22, hy); context.lineTo(hx - 6, hy); context.lineTo(hx, hy - 5);
    context.lineTo(hx + 6, hy); context.lineTo(hx + 22, hy);
    context.lineTo(hx + 6, hy + 1); context.lineTo(hx, hy + 6);
    context.lineTo(hx - 6, hy + 1); context.closePath(); context.fill();
    text('ATTITUDE', hx, hy + hr + 18, 12, '#9fb6c6', 'center');
    // Lit gauges, bottom right.
    gauge(1090, 618, 52, 'ALT', altFt, 4200, 'FT');
    gauge(1200, 618, 52, 'SPD', spdKts, 300, 'KT');
    // Next-ring pointer: a chevron toward the next ring + distance.
    const ring = world.nextRing();
    if (ring) {
      const dx = ring.x - plane.x;
      const dy = ring.y - plane.y;
      const dist = Math.max(0, Math.round(ring.z - plane.z));
      const angle = Math.atan2(dx, -dy);
      const px = FIELD.width / 2 + Math.sin(angle) * 150;
      const py = 300 + Math.cos(angle) * 90;
      context.save();
      context.translate(px, py);
      context.rotate(-angle);
      context.fillStyle = PALETTE.hudAmber;
      context.beginPath();
      context.moveTo(0, -14); context.lineTo(11, 10); context.lineTo(-11, 10);
      context.closePath(); context.fill();
      context.restore();
      text(`NEXT RING ${dist}m`, FIELD.width / 2, 120, 20, PALETTE.hudAmber, 'center');
    }
    // Centre crosshair.
    context.strokeStyle = 'rgba(234,247,255,0.85)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(FIELD.width / 2 - 14, 340); context.lineTo(FIELD.width / 2 + 14, 340);
    context.moveTo(FIELD.width / 2, 326); context.lineTo(FIELD.width / 2, 354);
    context.stroke();
    // Flash message.
    if (state.messageTimer > 0 && state.message) {
      context.textBaseline = 'alphabetic';
      text(state.message, FIELD.width / 2, 170, 30, PALETTE.hudAmber, 'center');
    }
    // Controls hint, first seconds only.
    if (state.elapsed < 9) {
      text('← → steer   ↑ ↓ climb / dive   SHIFT boost   P pause', FIELD.width / 2, 700, 16, 'rgba(234,247,255,0.8)', 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.hudLine;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.hudAmber, 'center');
  }

  const TITLE_LINES = [
    'Fly the ridge course: thread every golden ring,',
    'dodge the balloons, and never kiss the terrain.',
    'Steer with ← → or A D, climb with ↑ or W, dive with ↓ or S.',
    'Mouse steers too. Hold SHIFT to boost. P pauses.',
    '',
  ];
  const PAUSED_LINES = ['The ridge will wait for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: sky, terrain, clouds, rings, balloons, the plane, then HUD or a panel. */
  function draw(world, screen, best) {
    const state = world.state;
    const plane = state.plane;
    const cam = { x: plane.x * 0.55, y: plane.y + 7, z: plane.z - 26 };
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0b1520';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state, cam);
    // Base ground: the near field below the closest drawn segment would
    // otherwise show the mountain fill through as flat blue.
    context.fillStyle = PALETTE.grassA;
    context.fillRect(0, FIELD.horizonY, FIELD.width, FIELD.height - FIELD.horizonY);
    drawTerrain(state, cam);
    drawClouds(state, cam);
    drawRings(state, cam);
    drawBalloons(state, cam);
    drawPlane(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = `Best score ${best}`;
      drawPanel('SKYLINE RIDGE', TITLE_LINES, 'Press Space or click to take off');
      return;
    }
    drawHud(world, best);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `Score ${Math.floor(state.score)}`;
      OVER_LINES[1] = `Rings ${state.ringsHit} / ${state.ringsTotal}   Distance ${Math.floor(state.distance)} m`;
      OVER_LINES[2] = `Best ${best}`;
      drawPanel('Flight over', OVER_LINES, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
