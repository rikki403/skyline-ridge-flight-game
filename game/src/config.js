// Skyline Ridge — tuning numbers and colours in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, horizonY: 300 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Forward speed in world units per second; boost adds SPEED_BOOST. */
export const SPEED = { base: 118, boost: 62, min: 60 };

/** Lateral range of the flight corridor (world units, either side of centre). */
export const CORRIDOR = 90;
/** Altitude limits in feet (display) — the world uses metres 1:1 with feet/10. */
export const ALT = { min: 12, max: 420, start: 60 };
/** How fast the plane climbs / dives and banks, per second. */
export const PLANE = { climb: 46, dive: 58, lateral: 62, bankMax: 0.9, turn: 0.22 };

export const LIVES = 3;
export const RING_POINTS = 100;
export const RING_RADIUS = 16;
/** Rings are spaced this far apart along the course (world units). */
export const RING_GAP = 620;
/** The runway occupies this stretch of the course (world units). */
export const RUNWAY = { start: 0, end: 900 };
/** How far ahead the renderer draws (world units). */
export const DRAW_DISTANCE = 2600;
export const SEGMENT = 40;

export const PALETTE = {
  skyTop: '#1d4e89', skyMid: '#7db3e8', skyLow: '#cfe8f7',
  sun: '#fff3c4', sunCore: '#fffbe8',
  mountainFar: '#7d9cc4', mountainNear: '#4f7396',
  grassA: '#5da244', grassB: '#54963e', fieldA: '#c9a85c', fieldB: '#bfa054',
  rockA: '#8a7f74', rockB: '#7d7268', water: '#3f8fbf', sand: '#e0c98f',
  runway: '#3a3f46', runwayEdge: '#f2f2f2', runwayLine: '#ffd94d',
  ring: '#ffcf3d', ringGlow: '#ff9d00', ringDone: '#37d67a',
  planeBody: '#e8ecf1', planeWing: '#cdd6e0', planeAccent: '#e0492f',
  planeGlass: '#16324a', exhaust: '#ffb347',
  hudBg: 'rgba(8, 20, 32, 0.72)', hudLine: '#59d6ff', hudText: '#eaf7ff',
  hudAmber: '#ffcf3d', hudGreen: '#37d67a', hudRed: '#ff5a4d',
  panel: 'rgba(10, 24, 38, 0.88)', text: '#eef1f5', muted: '#aeb9c6',
  cloud: 'rgba(255,255,255,0.92)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'skyline-ridge.best';
