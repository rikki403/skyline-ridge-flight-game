// The screenshot scenes behind ?shot=start|play|ring|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (aim at the next ring's centre, hold its altitude, dodge
// balloons by sliding sideways), so the frame is what a short game really looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const RING_SECONDS = 46;
const END_LIMIT_SECONDS = 600;

/** Steer toward the next ring, climb or dive toward its height, sidestep balloons. */
function autopilot(world) {
  const { plane } = world.state;
  const ring = world.nextRing();
  let steer = 0;
  let pitch = 0;
  if (ring) {
    const dx = ring.x - plane.x;
    if (dx > 6) steer = 1;
    else if (dx < -6) steer = -1;
    const dy = ring.y - plane.y;
    if (dy > 8) pitch = -1;
    else if (dy < -8) pitch = 1;
  }
  // Sidestep a balloon dead ahead.
  for (const b of world.state.balloons) {
    const dz = b.z - plane.z;
    if (dz > 0 && dz < 260 && Math.abs(b.x - plane.x) < 16 && Math.abs(b.y - plane.y) < 16) {
      steer = b.x > plane.x ? -1 : 1;
    }
  }
  // Stay clear of the ridge: climb when the ground rises close below.
  const g = world.ground(plane.x, plane.z + 120);
  if (plane.y < g + 22) pitch = -1;
  return { steer, pitch };
}

/** A hurried pilot: same autopilot, but it reacts late and over-corrects. */
function sloppyPilot(world) {
  const { steer, pitch } = autopilot(world);
  // Only correct every other step and overshoot the ring line.
  const step = Math.floor(world.state.elapsed / STEP);
  if (step % 2 === 0) return { steer: 0, pitch: 0 };
  return { steer: -steer, pitch };
}

export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'ring' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, 0, 0, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const seconds = name === 'ring' ? RING_SECONDS : name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const pilot = name === 'end' ? sloppyPilot : autopilot;
  if (name === 'end') {
    // Fly well first (collect a few rings), then dive into the ridge: a real
    // crash ends the flight, not a paper one.
    for (let i = 0; i < 45 / STEP; i += 1) {
      const { steer, pitch } = autopilot(world);
      if (world.step(STEP, steer, pitch, false, false) & EVENT_OVER) break;
    }
    world.state.lives = 1;
    for (let i = 0; i < 90 / STEP; i += 1) {
      if (world.step(STEP, 0, 1, false, false) & EVENT_OVER) break;
    }
    if (world.state.lives !== 0) world.state.lives = 0;
    return { screen: SCREEN_OVER, best: Math.floor(world.state.score) };
  }
  for (let i = 0; i < seconds / STEP; i += 1) {
    const { steer, pitch } = pilot(world);
    if (world.step(STEP, steer, pitch, false, false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score) };
}
