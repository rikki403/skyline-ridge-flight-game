// The game's rules and state, with no drawing and no browser in it: the plane,
// the seeded ridge terrain, the target rings, the hot-air balloons to dodge,
// score, rings, lives and distance. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.
import { ALT, CORRIDOR, PLANE, RING_GAP, RING_POINTS, RING_RADIUS, RUNWAY, SEGMENT, SPEED } from './config.js';

export const EVENT_RING = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_BOOST = 8;

/** Smooth noise from a seed: a few sines with fixed phases, cheap and stable. */
function makeNoise(random) {
  const p1 = random() * 6.283; const p2 = random() * 6.283; const p3 = random() * 6.283;
  const a1 = 14 + random() * 10; const a2 = 7 + random() * 6; const a3 = 3 + random() * 3;
  return function noise(z) {
    return a1 * Math.sin(z * 0.0011 + p1) + a2 * Math.sin(z * 0.0029 + p2) + a3 * Math.sin(z * 0.0071 + p3);
  };
}

/** Ground height (world units) at lateral x and course distance z. */
function makeGround(noise) {
  return function ground(x, z) {
    const ridge = noise(z);
    // A valley floor along the flight corridor, rising ridges at the edges
    // (capped, so the ground plane stays below the camera), and a lake basin
    // on the left where the coast runs.
    const side = Math.min(Math.abs(x) / CORRIDOR, 1.5);
    let h = 9 + ridge * 0.38 + side * side * 16;
    if (x < -52) h -= 10; // lake basin to the west
    return Math.max(-8, h);
  };
}

export function createWorld(random) {
  const noise = makeNoise(random);
  const ground = makeGround(noise);
  // Ring course: fixed ahead of the plane, generated once from the seed.
  const rings = [];
  const balloons = [];
  const clouds = [];
  for (let i = 0; i < 40; i += 1) {
    const z = RUNWAY.end + 500 + i * RING_GAP;
    rings.push({
      z,
      x: (random() * 2 - 1) * 52,
      y: 55 + random() * 120,
      passed: false, hit: false,
    });
  }
  for (let i = 0; i < 26; i += 1) {
    const z = RUNWAY.end + 900 + i * 780 + random() * 300;
    balloons.push({
      z,
      x: (random() * 2 - 1) * 70,
      y: 60 + random() * 130,
      hue: random(),
      bob: random() * 6.283,
    });
  }
  for (let i = 0; i < 34; i += 1) {
    clouds.push({
      z: random() * 9000,
      x: (random() * 2 - 1) * 420,
      y: 190 + random() * 150,
      s: 26 + random() * 42,
    });
  }

  const plane = {
    x: 0, y: ALT.start, z: 0, heading: 0, bank: 0, pitch: 0,
    speed: SPEED.base, boost: 0,
  };
  const state = {
    plane, rings, balloons, clouds, ground,
    score: 0, ringsHit: 0, ringsTotal: rings.length, lives: 3,
    distance: 0, elapsed: 0, crashed: false, crashTimer: 0,
    message: '', messageTimer: 0, onRunway: true,
  };

  function reset() {
    plane.x = 0; plane.y = ALT.start; plane.z = 0;
    plane.heading = 0; plane.bank = 0; plane.pitch = 0;
    plane.speed = SPEED.base; plane.boost = 0;
    for (const r of rings) { r.passed = false; r.hit = false; }
    state.score = 0; state.ringsHit = 0; state.lives = 3;
    state.distance = 0; state.elapsed = 0;
    state.crashed = false; state.crashTimer = 0;
    state.message = ''; state.messageTimer = 0; state.onRunway = true;
  }

  function flash(text) {
    state.message = text;
    state.messageTimer = 2.2;
  }

  /** The next ring the plane has not reached yet. */
  function nextRing() {
    for (const r of rings) if (!r.passed) return r;
    return null;
  }

  function crash(events) {
    state.lives -= 1;
    state.crashed = true;
    state.crashTimer = 1.4;
    plane.speed = SPEED.min;
    if (state.lives <= 0) return events | EVENT_HIT | EVENT_OVER;
    return events | EVENT_HIT;
  }

  /**
   * One fixed step. `steer` is -1/0/1 (bank), `pitch` is -1 climb / 1 dive,
   * `boost` holds the throttle open. With `harmless` set (the title screen's
   * backdrop) the plane flies itself and nothing can crash it.
   */
  function step(dt, steer, pitch, boost, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    if (state.crashed) {
      state.crashTimer -= dt;
      plane.y = Math.max(ground(plane.x, plane.z) + 2, plane.y - 30 * dt);
      if (state.crashTimer <= 0) {
        if (state.lives <= 0) return EVENT_OVER;
        state.crashed = false;
        plane.y = ALT.start + 40;
        plane.x = 0;
        plane.speed = SPEED.base;
        flash('Back in the air — watch the ridge!');
      }
      return events;
    }

    // Banking turns the plane: heading drifts with the bank, lateral speed follows.
    const targetBank = steer * PLANE.bankMax;
    plane.bank += (targetBank - plane.bank) * Math.min(1, dt * 5);
    plane.heading += plane.bank * PLANE.turn * dt * 2.2;
    plane.x += (plane.bank * PLANE.lateral * 1.15 + Math.sin(plane.heading) * 26) * dt;
    plane.x = Math.max(-CORRIDOR, Math.min(CORRIDOR, plane.x));

    // Pitch climbs and dives; speed bleeds in a climb, builds in a dive.
    const targetPitch = pitch * 0.5;
    plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 4);
    plane.y += (-plane.pitch * PLANE.climb * 1.6) * dt;
    if (pitch < 0) plane.speed = Math.max(SPEED.min, plane.speed - 26 * dt);
    if (pitch > 0) plane.speed = Math.min(SPEED.base + SPEED.boost, plane.speed + 18 * dt);
    if (boost) {
      plane.speed = Math.min(SPEED.base + SPEED.boost, plane.speed + 90 * dt);
      plane.boost = 1;
      events |= EVENT_BOOST;
    } else {
      plane.boost = 0;
      plane.speed += (SPEED.base - plane.speed) * Math.min(1, dt * 0.8);
    }
    plane.y = Math.max(ALT.min, Math.min(ALT.max, plane.y));

    const dz = plane.speed * dt;
    const prevZ = plane.z;
    plane.z += dz;
    state.distance += dz;
    state.score += dz * 0.02;
    state.onRunway = plane.z >= RUNWAY.start && plane.z <= RUNWAY.end;

    // Rings: crossing a ring's z settles it — through the hoop or missed.
    for (const r of rings) {
      if (r.passed || prevZ >= r.z || plane.z < r.z) continue;
      r.passed = true;
      const dx = plane.x - r.x;
      const dy = plane.y - r.y;
      if (dx * dx + dy * dy < RING_RADIUS * RING_RADIUS) {
        r.hit = true;
        state.ringsHit += 1;
        state.score += RING_POINTS;
        events |= EVENT_RING;
        flash(`RING! +${RING_POINTS}  (${state.ringsHit}/${state.ringsTotal})`);
      }
    }

    if (!harmless) {
      // Terrain: flying into the ridge ends the run (or a life).
      const g = ground(plane.x, plane.z);
      if (plane.y <= g + 3) {
        flash('TERRAIN! You clipped the ridge.');
        return crash(events);
      }
      // Balloons: a slow, fat obstacle — clip one and you bounce off hard.
      for (const b of balloons) {
        if (prevZ >= b.z || plane.z < b.z) continue;
        const dx = plane.x - b.x;
        const dy = plane.y - (b.y + Math.sin(state.elapsed * 0.7 + b.bob) * 4);
        if (dx * dx + dy * dy < 15 * 15) {
          flash('BALLOON! Watch the sky.');
          return crash(events);
        }
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, nextRing, ground, flash };
}
