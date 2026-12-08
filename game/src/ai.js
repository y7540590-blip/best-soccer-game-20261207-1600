// The brains for every player the human is not controlling: goalkeepers hold their
// line, the nearest outfield player presses the ball, teammates spread into space,
// and a carrier with the ball dribbles, passes when pressed and shoots in range.
// The same brain steers the human's player in the screenshot autopilot, so a staged
// scene is a real match played forward.

import { FORMATION, GOAL, PITCH, PLAYER } from './config.js';
import { choosePassTarget } from './physics.js';

function ownGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.width;
}

function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
}

function goalCentreY() {
  return PITCH.y + PITCH.height / 2;
}

/** A role's home spot, mirrored for the away team and pulled toward the ball. */
function anchorFor(state, player) {
  const [fx, fy] = FORMATION[player.role];
  const across = player.team === 0 ? fx : 1 - fx;
  const down = player.team === 0 ? fy : 1 - fy;
  const ballPull = 0.12;
  const x = PITCH.x + across * PITCH.width + (state.ball.x - (PITCH.x + PITCH.width / 2)) * ballPull;
  const y = PITCH.y + down * PITCH.height + (state.ball.y - (PITCH.y + PITCH.height / 2)) * ballPull * 0.5;
  return { x, y };
}

function toward(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return { x: 0, y: 0 };
  return { x: dx / dist, y: dy / dist };
}

function nearestOf(state, team, x, y, exclude) {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p === exclude || p.role === 'GK') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { player: best, dist: bestDist };
}

/**
 * Where the goalkeeper stands: on the line between the ball and the goal centre,
 * a short step off the line, so it is on the shot's path. Shading toward the
 * ball's height alone left it ~50px off that line and let central shots through.
 */
function keeperTarget(state, player) {
  const gx = ownGoalX(player.team);
  const gy = goalCentreY();
  const dx = state.ball.x - gx;
  const dy = state.ball.y - gy;
  const dist = Math.hypot(dx, dy) || 1;
  const standOff = 34;
  return {
    x: gx + (dx / dist) * standOff,
    y: Math.max(gy - GOAL.mouth / 2 + 8, Math.min(gy + GOAL.mouth / 2 - 8, gy + (dy / dist) * standOff)),
  };
}

/**
 * Decide one AI player's move this step. Returns { dir, pass, shoot, sprint }:
 * dir is a unit vector (or 0,0), pass/shoot are one-shot actions, sprint holds.
 */
export function decidePlayer(state, player) {
  const ball = state.ball;
  const carrier = ball.owner;
  const out = { dir: { x: 0, y: 0 }, pass: false, shoot: false, sprint: false };

  if (player.role === 'GK') {
    // A keeper who catches the ball distributes it at once instead of standing
    // on it in front of an open net.
    if (carrier === player) {
      const target = choosePassTarget(state, player);
      if (target) {
        out.pass = true;
        player.passTarget = target;
      }
      return out;
    }
    // Meet a pass played back to the keeper, so it cannot sail past into the net.
    if (ball.target === player) {
      out.dir = toward(player, { x: ball.x, y: ball.y });
      return out;
    }
    // A carrier closing on the goal gets met, not watched: step out and cut the
    // angle, sprinting, so the shot meets the keeper instead of an empty net.
    // (Standing on the line let carriers dribble past to point-blank shots.)
    const closing = carrier && carrier.team !== player.team
      && Math.hypot(carrier.x - ownGoalX(player.team), carrier.y - goalCentreY()) < 170;
    if (closing) {
      out.dir = toward(player, { x: carrier.x, y: carrier.y });
      out.sprint = true;
      return out;
    }
    // Rush a loose ball only when it is slow and close; charging out at every
    // loose ball left the net open for the rebound.
    const looseNearGoal = !carrier && Math.abs(ball.x - ownGoalX(player.team)) < 120 && Math.hypot(ball.vx, ball.vy) < 200;
    const target = looseNearGoal ? { x: ball.x, y: ball.y } : keeperTarget(state, player);
    out.dir = toward(player, target);
    return out;
  }

  const myBall = carrier && carrier.team === player.team;
  const theirBall = carrier && carrier.team !== player.team;

  if (carrier === player) {
    const gx = attackGoalX(player.team);
    const gy = goalCentreY();
    const distGoal = Math.hypot(gx - player.x, gy - player.y);
    const press = nearestOf(state, 1 - player.team, player.x, player.y, null);
    if (distGoal < 230 && player.shootCd <= 0 && state.rng() < 0.025) {
      out.shoot = true;
      player.shootCd = 4;
      return out;
    }
    // Pressed in range, keep the ball and shoot instead of passing it away.
    if (press.dist < 38 && player.passCd <= 0 && distGoal > 260) {
      const target = choosePassTarget(state, player);
      if (target) {
        out.pass = true;
        player.passTarget = target;
        player.passCd = 1.2;
        return out;
      }
    }
    const weave = Math.sin(state.clock * 2 + player.num * 1.7) * 0.35;
    const dir = toward(player, { x: gx, y: gy });
    const px = -dir.y * weave;
    const py = dir.x * weave;
    const length = Math.hypot(dir.x + px, dir.y + py) || 1;
    out.dir = { x: (dir.x + px) / length, y: (dir.y + py) / length };
    out.sprint = distGoal > 320 && player.stamina > 30;
    return out;
  }

  if (theirBall || !carrier) {
    const chase = nearestOf(state, player.team, ball.x, ball.y, null);
    if (chase.player === player) {
      out.dir = toward(player, { x: ball.x, y: ball.y });
      out.sprint = Math.hypot(ball.x - player.x, ball.y - player.y) > 200 && player.stamina > 25;
      return out;
    }
    if (theirBall) {
      const gx = ownGoalX(player.team);
      const mid = { x: (ball.x + gx) / 2, y: (ball.y + goalCentreY()) / 2 };
      out.dir = toward(player, mid);
      return out;
    }
  }

  if (myBall) {
    const anchor = anchorFor(state, player);
    const attackShift = player.team === 0 ? 60 : -60;
    out.dir = toward(player, { x: anchor.x + attackShift, y: anchor.y });
    return out;
  }

  const anchor = anchorFor(state, player);
  out.dir = toward(player, anchor);
  return out;
}
