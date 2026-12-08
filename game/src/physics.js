// The match's physics, kept apart from its rules: how players and the ball move, how
// the ball bounces and crosses the line, how a pass or a shot leaves the foot, and
// how a tackle wins the ball back. Everything here is deterministic: no clock, no
// Math.random — the world's seeded generator is the only source of chance.

import { BALL, GOAL, PITCH, PLAYER } from './config.js';

function goalCentreY() {
  return PITCH.y + PITCH.height / 2;
}

function mouthTop() {
  return goalCentreY() - GOAL.mouth / 2;
}

function mouthBottom() {
  return goalCentreY() + GOAL.mouth / 2;
}

/** Steer a player toward a velocity and integrate it, keeping it inside the pitch. */
export function movePlayer(player, dir, speed, dt) {
  const blend = Math.min(1, 12 * dt);
  player.vx += (dir.x * speed - player.vx) * blend;
  player.vy += (dir.y * speed - player.vy) * blend;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = Math.max(PITCH.x + player.radius, Math.min(PITCH.x + PITCH.width - player.radius, player.x));
  player.y = Math.max(PITCH.y + player.radius, Math.min(PITCH.y + PITCH.height - player.radius, player.y));
  if (Math.hypot(player.vx, player.vy) > 20) {
    const length = Math.hypot(player.vx, player.vy);
    player.faceX = player.vx / length;
    player.faceY = player.vy / length;
  }
}

/**
 * Advance a loose ball one step. Returns 'home' when it crosses the right goal line
 * inside the mouth (EMBER scores), 'away' for the left one, or null. A ball the
 * carrier owns rides at their feet instead and is not stepped here.
 */
export function stepBall(ball, dt) {
  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + owner.faceX * (PLAYER.radius + BALL.radius + 2);
    ball.y = owner.y + owner.faceY * (PLAYER.radius + BALL.radius + 2);
    ball.z = 0;
    ball.vz = 0;
    return null;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const top = PITCH.y + BALL.radius;
  const bottom = PITCH.y + PITCH.height - BALL.radius;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = -ball.vy * 0.6;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -ball.vy * 0.6;
  }
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  if (ball.x < left - GOAL.depth) {
    if (ball.y > mouthTop() && ball.y < mouthBottom()) return 'away';
    ball.x = left + BALL.radius;
    ball.vx = -ball.vx * 0.55;
  } else if (ball.x > right + GOAL.depth) {
    if (ball.y > mouthTop() && ball.y < mouthBottom()) return 'home';
    ball.x = right - BALL.radius;
    ball.vx = -ball.vx * 0.55;
  }
  return null;
}

/**
 * A loose ball on the ground meets a player: trapped when it arrives slowly enough
 * (or it was passed to them), blocked — damped and deflected — when it arrives as a
 * shot. Returns the new owner, 'block', or null.
 */
export function trapCheck(state) {
  const ball = state.ball;
  // A ball above knee height cannot be trapped; low shots and passes can.
  if (ball.owner || ball.z > 16) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const player of state.players) {
    const dx = ball.x - player.x;
    const dy = ball.y - player.y;
    if (Math.hypot(dx, dy) > player.radius + BALL.radius + 2) continue;
    // A goalkeeper near its own line catches even a hard shot; outfielders only
    // trap slower balls and block the rest.
    const gx = player.team === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const keeperCatch = player.role === 'GK' && Math.abs(ball.x - gx) < 140;
    const limit = ball.target === player ? BALL.trapPassSpeed : keeperCatch ? 950 : BALL.trapSpeed;
    if (speed <= limit) {
      ball.owner = player;
      ball.target = null;
      ball.vx = 0;
      ball.vy = 0;
      return player;
    }
    const length = Math.max(1, Math.hypot(dx, dy));
    const nx = dx / length;
    const ny = dy / length;
    const along = ball.vx * nx + ball.vy * ny;
    ball.vx = (ball.vx - 2 * along * nx) * BALL.blockDamp;
    ball.vy = (ball.vy - 2 * along * ny) * BALL.blockDamp;
    return 'block';
  }
  return null;
}

/** Pick the teammate a pass should go to: aligned with the passer's facing, near, open. */
export function choosePassTarget(state, passer) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    const align = (dx * passer.faceX + dy * passer.faceY) / dist;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === passer.team) continue;
      nearestFoe = Math.min(nearestFoe, Math.hypot(mate.x - foe.x, mate.y - foe.y));
    }
    const score = align * 2 - dist / 800 + Math.min(nearestFoe, 300) / 300;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Send the ball from the passer toward a teammate, with a small hop. */
export function doPass(state, passer, target) {
  const ball = state.ball;
  const aimX = target.x + target.vx * 0.15;
  const aimY = target.y + target.vy * 0.15;
  const dx = aimX - passer.x;
  const dy = aimY - passer.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  ball.owner = null;
  ball.target = target;
  ball.vx = (dx / dist) * BALL.passSpeed;
  ball.vy = (dy / dist) * BALL.passSpeed;
  ball.vz = 60;
  ball.lastTouch = passer;
}

/** Strike the ball at the opposing goal, rising as it travels. */
export function doShoot(state, shooter) {
  const ball = state.ball;
  const goalX = shooter.team === 0 ? PITCH.x + PITCH.width : PITCH.x;
  // Aim near the centre with a small spread, so placed shots beat the keeper
  // and wild ones miss the mouth and come back off the post.
  const aimY = goalCentreY() + shooter.faceY * 46 + (state.rng() - 0.5) * 56;
  const dx = goalX - shooter.x;
  const dy = aimY - shooter.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  ball.owner = null;
  ball.target = null;
  ball.vx = (dx / dist) * BALL.shootSpeed;
  ball.vy = (dy / dist) * BALL.shootSpeed;
  ball.vz = BALL.shootRise;
  ball.lastTouch = shooter;
}

/**
 * A defender touching the ball carrier tries to win it: a coin flip, through the
 * world's seeded generator. Returns 'steal', 'kept', or null when out of range.
 */
export function attemptTackle(state, defender) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (!carrier || carrier.team === defender.team) return null;
  if (defender.tackleCd > 0) return null;
  const dist = Math.hypot(carrier.x - defender.x, carrier.y - defender.y);
  if (dist > PLAYER.tackleRange + BALL.radius) return null;
  defender.tackleCd = PLAYER.tackleCooldown;
  if (state.rng() < 0.55) {
    ball.owner = defender;
    ball.target = null;
    ball.vx = 0;
    ball.vy = 0;
    return 'steal';
  }
  return 'kept';
}
