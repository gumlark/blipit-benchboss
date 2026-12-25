/**
 * Playback motion. The tape still decides the goal. This only moves bodies between marks.
 * Fixed arithmetic, no Math.random, so a seed's night stays the same night.
 */

export type Mover = { x: number; y: number; vx: number; vy: number };

export type Skating = {
  puck: Mover;
  home: Mover[];
  away: Mover[];
  officials: Mover[];
};

export type Mark = { x: number; y: number };

const HALF_LENGTH = 100;
const HALF_WIDTH = 42.5;
const CORNER = 28;

export const still = (x = 0, y = 0): Mover => ({ x, y, vx: 0, vy: 0 });

export const openSkating = (): Skating => ({
  puck: still(),
  home: Array.from({ length: 6 }, () => still()),
  away: Array.from({ length: 6 }, () => still()),
  officials: Array.from({ length: 4 }, () => still()),
});

/** Feet per second. Ninety kilograms skates at full speed. Heavier is a little slower. */
export const skateSpeed = (weightKg: number): number => {
  const lean = Math.max(0.82, Math.min(1.08, 1 - (weightKg - 90) / 200));
  return 29 * lean;
};

/** Stay on the sheet. A board takes most of the speed coming into it. */
export const boards = (body: Mover, restitution = 0.4): void => {
  const ax = Math.abs(body.x);
  const ay = Math.abs(body.y);
  const insetL = HALF_LENGTH - CORNER;
  const insetW = HALF_WIDTH - CORNER;
  if (ax > insetL && ay > insetW) {
    const cx = Math.sign(body.x) * insetL;
    const cy = Math.sign(body.y) * insetW;
    const dx = body.x - cx;
    const dy = body.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > CORNER) {
      const nx = dx / dist;
      const ny = dy / dist;
      body.x = cx + nx * CORNER;
      body.y = cy + ny * CORNER;
      const into = body.vx * nx + body.vy * ny;
      if (into > 0) {
        body.vx -= (1 + restitution) * into * nx;
        body.vy -= (1 + restitution) * into * ny;
      }
    }
    return;
  }
  if (body.x > HALF_LENGTH) {
    body.x = HALF_LENGTH;
    body.vx = -Math.abs(body.vx) * restitution;
  } else if (body.x < -HALF_LENGTH) {
    body.x = -HALF_LENGTH;
    body.vx = Math.abs(body.vx) * restitution;
  }
  if (body.y > HALF_WIDTH) {
    body.y = HALF_WIDTH;
    body.vy = -Math.abs(body.vy) * restitution;
  } else if (body.y < -HALF_WIDTH) {
    body.y = -HALF_WIDTH;
    body.vy = Math.abs(body.vy) * restitution;
  }
};

export const skateToward = (body: Mover, mark: Mark, dt: number, maxSpeed: number): void => {
  const dx = mark.x - body.x;
  const dy = mark.y - body.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.6) {
    body.vx += (dx / dist) * 55 * dt;
    body.vy += (dy / dist) * 55 * dt;
  } else {
    body.vx *= Math.exp(-8 * dt);
    body.vy *= Math.exp(-8 * dt);
  }
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > maxSpeed) {
    body.vx = (body.vx / speed) * maxSpeed;
    body.vy = (body.vy / speed) * maxSpeed;
  }
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  boards(body, 0.2);
};

/** One release. Later frames only steer and let the puck coast. */
export const release = (body: Mover, mark: Mark, speed: number): void => {
  const dx = mark.x - body.x;
  const dy = mark.y - body.y;
  const dist = Math.hypot(dx, dy) || 1;
  body.vx = (dx / dist) * speed;
  body.vy = (dy / dist) * speed;
};

/** Push a body away from a point. A hit, not a new target. */
export const shove = (body: Mover, from: Mark, power: number): void => {
  const dx = body.x - from.x;
  const dy = body.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  body.vx += (dx / dist) * power;
  body.vy += (dy / dist) * power;
};

export const slidePuck = (body: Mover, mark: Mark, dt: number): void => {
  const dx = mark.x - body.x;
  const dy = mark.y - body.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.8) {
    body.vx += (dx / dist) * 34 * dt;
    body.vy += (dy / dist) * 34 * dt;
  }
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > 85) {
    body.vx = (body.vx / speed) * 85;
    body.vy = (body.vy / speed) * 85;
  }
  const drag = Math.exp(-0.7 * dt);
  body.vx *= drag;
  body.vy *= drag;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  boards(body, 0.62);
};

export type Drive = {
  puck: Mark;
  home: Mark[];
  away: Mark[];
  officials: Mark[];
  speed: number;
};

export const stepSkating = (state: Skating, drive: Drive, dt: number): void => {
  const step = Math.max(0, Math.min(dt, 0.05));
  slidePuck(state.puck, drive.puck, step);
  state.home.forEach((body, index) =>
    skateToward(body, drive.home[index] ?? drive.puck, step, drive.speed * (index === 5 ? 0.45 : 1)),
  );
  state.away.forEach((body, index) =>
    skateToward(body, drive.away[index] ?? drive.puck, step, drive.speed * (index === 5 ? 0.45 : 1)),
  );
  state.officials.forEach((body, index) =>
    skateToward(body, drive.officials[index] ?? drive.puck, step, drive.speed * 0.55),
  );
};
