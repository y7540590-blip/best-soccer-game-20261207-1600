// The match itself: teams, the clock, kickoffs, goals and who the human controls.
// A step advances the ball and every player by one fixed slice of time and reports
// what happened as event bits, so the loop can play the matching sounds. The world
// never reads the wall clock or Math.random: its seeded generator decides tackles,
// shots and every other chance, so a fixed seed replays the same match.

import { FORMATION, GOAL, GOAL_PAUSE, MATCH_SECONDS, PITCH, PLAYER, ROLES, TEAMS } from './config.js';
import { decidePlayer } from './ai.js';
import { attemptTackle, choosePassTarget, doPass, doShoot, movePlayer, stepBall, trapCheck } from './physics.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_STEAL = 8;
export const EVENT_BLOCK = 16;

function goalCentreY() {
  return PITCH.y + PITCH.height / 2;
}

function makePlayer(team, role, index) {
  return {
    team,
    role,
    num: team === 0 ? [1, 4, 8, 10][index] : [1, 5, 8, 9][index],
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: PLAYER.radius,
    stamina: PLAYER.staminaMax,
    tackleCd: 0,
    shootCd: 0,
    passCd: 0,
    passTarget: null,
    faceX: team === 0 ? 1 : -1,
    faceY: 0,
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: null, target: null, lastTouch: null },
    score: [0, 0],
    clock: MATCH_SECONDS,
    phase: 'title',
    goalTimer: 0,
    lastGoal: -1,
    cheer: 0,
    time: 0,
    controlled: null,
    rng: random,
  };

  /** Place every player on their formation spot; the kickoff team owns the ball. */
  function setupKickoff(kickoffTeam) {
    for (const player of state.players) {
      const [fx, fy] = FORMATION[player.role];
      const across = player.team === 0 ? fx : 1 - fx;
      const down = player.team === 0 ? fy : 1 - fy;
      player.x = PITCH.x + across * PITCH.width;
      player.y = PITCH.y + down * PITCH.height;
      player.vx = 0;
      player.vy = 0;
      player.stamina = PLAYER.staminaMax;
      player.tackleCd = 0;
      player.shootCd = 0;
      player.passCd = 0;
      player.passTarget = null;
      player.faceX = player.team === 0 ? 1 : -1;
      player.faceY = 0;
    }
    const kickoff = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    state.ball.x = PITCH.x + PITCH.width / 2;
    state.ball.y = goalCentreY();
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.owner = kickoff;
    state.ball.target = null;
    state.ball.lastTouch = kickoff;
    state.controlled = kickoffTeam === 0 ? kickoff : nearestHomeToBall();
  }

  /**
   * The goalkeeper is solid: a pair involving the keeper is pushed apart, so the
   * keeper standing in the carrier's path blocks the dribble instead of being
   * run through. Outfielders stay ghosted past each other, so a press is a
   * tackle chance, not a wall — making every player solid choked attacks off.
   */
  function separatePlayers() {
    const players = state.players;
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        if (a.role !== 'GK' && b.role !== 'GK') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = a.radius + b.radius;
        if (dist <= 0 || dist >= min) continue;
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        for (const p of [a, b]) {
          p.x = Math.max(PITCH.x + p.radius, Math.min(PITCH.x + PITCH.width - p.radius, p.x));
          p.y = Math.max(PITCH.y + p.radius, Math.min(PITCH.y + PITCH.height - p.radius, p.y));
        }
      }
    }
  }

  function nearestHomeToBall() {
    let best = null;
    let bestDist = Infinity;
    for (const player of state.players) {
      if (player.team !== 0 || player.role === 'GK') continue;
      const d = Math.hypot(player.x - state.ball.x, player.y - state.ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = player;
      }
    }
    return best;
  }

  /** The human controls the ball carrier when EMBER has it, else the nearest outfielder. */
  function switchControl() {
    const owner = state.ball.owner;
    if (owner && owner.team === 0 && owner.role !== 'GK') {
      state.controlled = owner;
      return;
    }
    state.controlled = nearestHomeToBall();
  }

  function reset() {
    state.players = [];
    for (let team = 0; team < 2; team += 1) {
      for (let i = 0; i < ROLES.length; i += 1) state.players.push(makePlayer(team, ROLES[i], i));
    }
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.phase = 'title';
    state.goalTimer = 0;
    state.lastGoal = -1;
    state.cheer = 0;
    state.time = 0;
    setupKickoff(0);
  }

  reset();

  function step(dt, driver, attract) {
    let events = 0;
    state.time += dt;
    state.cheer = Math.max(0, state.cheer - dt * 0.25);

    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      for (const player of state.players) {
        const [fx, fy] = FORMATION[player.role];
        const across = player.team === 0 ? fx : 1 - fx;
        const down = player.team === 0 ? fy : 1 - fy;
        const tx = PITCH.x + across * PITCH.width;
        const ty = PITCH.y + down * PITCH.height;
        const dx = tx - player.x;
        const dy = ty - player.y;
        const dist = Math.hypot(dx, dy);
        const dir = dist > 4 ? { x: dx / dist, y: dy / dist } : { x: 0, y: 0 };
        movePlayer(player, dir, PLAYER.speed * 0.4, dt);
      }
      if (state.goalTimer <= 0) {
        setupKickoff(1 - state.lastGoal);
        state.phase = 'play';
      }
      return events;
    }

    if (state.phase === 'over') return events;

    // The title screen plays a silent attract match behind it: every player is AI.
    if (state.phase === 'title' || attract) {
      for (const player of state.players) {
        const decision = decidePlayer(state, player);
        movePlayer(player, decision.dir, PLAYER.speed, dt);
      }
      separatePlayers();
      const scored = stepBall(state.ball, dt);
      if (scored) setupKickoff(scored === 'home' ? 1 : 0);
      trapCheck(state);
      return events;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return events | EVENT_OVER;
    }

    const controlled = state.controlled;
    for (const player of state.players) {
      player.tackleCd = Math.max(0, player.tackleCd - dt);
      player.shootCd = Math.max(0, player.shootCd - dt);
      player.passCd = Math.max(0, player.passCd - dt);
    }

    if (controlled) {
      const sprinting = driver.sprint && controlled.stamina > 1 && (driver.dir.x !== 0 || driver.dir.y !== 0);
      const speed = sprinting ? PLAYER.sprint : PLAYER.speed;
      if (sprinting) controlled.stamina = Math.max(0, controlled.stamina - PLAYER.staminaDrain * dt);
      else controlled.stamina = Math.min(PLAYER.staminaMax, controlled.stamina + PLAYER.staminaRegen * dt);
      movePlayer(controlled, driver.dir, speed, dt);
      if (state.ball.owner === controlled) {
        if (driver.shoot) {
          doShoot(state, controlled);
          events |= EVENT_KICK;
        } else if (driver.pass) {
          const target = choosePassTarget(state, controlled);
          if (target) {
            doPass(state, controlled, target);
            events |= EVENT_KICK;
          }
        } else if (driver.click) {
          let target = null;
          let bestDist = Infinity;
          for (const mate of state.players) {
            if (mate.team !== 0 || mate === controlled) continue;
            const d = Math.hypot(mate.x - driver.click.x, mate.y - driver.click.y);
            if (d < bestDist) {
              bestDist = d;
              target = mate;
            }
          }
          if (target) {
            doPass(state, controlled, target);
            events |= EVENT_KICK;
          }
        }
      }
    }

    for (const player of state.players) {
      if (player === controlled) continue;
      const decision = decidePlayer(state, player);
      const sprinting = decision.sprint && player.stamina > 1 && (decision.dir.x !== 0 || decision.dir.y !== 0);
      const speed = sprinting ? PLAYER.sprint : PLAYER.speed;
      if (sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
      else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
      movePlayer(player, decision.dir, speed, dt);
      if (state.ball.owner === player) {
        if (decision.shoot) {
          doShoot(state, player);
          events |= EVENT_KICK;
        } else if (decision.pass && decision.passTarget) {
          doPass(state, player, decision.passTarget);
          events |= EVENT_KICK;
        }
      }
    }

    for (const player of state.players) {
      const result = attemptTackle(state, player);
      if (result === 'steal') events |= EVENT_STEAL;
    }

    separatePlayers();

    const scored = stepBall(state.ball, dt);
    const trapped = trapCheck(state);
    if (trapped === 'block') events |= EVENT_BLOCK;
    if (trapped && trapped !== 'block') switchControl();

    if (scored) {
      const team = scored === 'home' ? 0 : 1;
      state.score[team] += 1;
      state.lastGoal = team;
      state.phase = 'goal';
      state.goalTimer = GOAL_PAUSE;
      state.cheer = 1;
      state.ball.x = PITCH.x + PITCH.width / 2;
      state.ball.y = goalCentreY();
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.ball.owner = null;
      state.ball.target = null;
      return events | EVENT_GOAL;
    }

    switchControl();
    return events;
  }

  return { state, reset, setupKickoff, switchControl, step };
}