// Everything the eye sees: the stands and their crowd, the striped pitch with its
// markings and goals, the players and the ball, the scoreboard and clock, and the
// title, goal and full-time screens. The renderer only paints; it never moves
// anything, so a screenshot of a staged world is exactly what a player would see.

import { GOAL, PALETTE, PITCH, TEAMS, VIEW } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLORS = ['#e8e4d8', '#c9d4e8', '#e8b4b4', '#b4e8c9', '#e8d28a', '#d8b4e8'];

function goalCentreY() {
  return PITCH.y + PITCH.height / 2;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  // The crowd, fixed for the session: dots in the stands with a colour and a phase,
  // so the stands look the same in every frame and jump together on a goal.
  const crowd = [];
  const crowdRandom = createRandom(20261208);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 96; col += 1) {
      crowd.push({
        x: 30 + col * 13 + crowdRandom() * 6,
        y: 14 + row * 13 + crowdRandom() * 5,
        color: CROWD_COLORS[Math.floor(crowdRandom() * CROWD_COLORS.length)],
        phase: crowdRandom() * Math.PI * 2,
      });
      crowd.push({
        x: 30 + col * 13 + crowdRandom() * 6,
        y: VIEW.height - 52 + row * 13 + crowdRandom() * 5,
        color: CROWD_COLORS[Math.floor(crowdRandom() * CROWD_COLORS.length)],
        phase: crowdRandom() * Math.PI * 2,
      });
    }
  }

  function drawStands(state) {
    ctx.fillStyle = PALETTE.stands;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const jump = state.cheer;
    for (const dot of crowd) {
      const lift = jump > 0 ? Math.abs(Math.sin(dot.phase + state.time * 7)) * 7 * jump : 0;
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - lift, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    const stripeW = PITCH.width / 12;
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, goalCentreY(), 70, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, goalCentreY(), 4, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), goalCentreY() - 190, 150, 380);
      ctx.strokeRect(Math.min(gx, gx + dir * 60), goalCentreY() - 110, 60, 220);
      ctx.beginPath();
      ctx.arc(gx, goalCentreY(), 60, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      ctx.stroke();
    }
    for (const corner of [[PITCH.x, PITCH.y], [PITCH.x + PITCH.width, PITCH.y], [PITCH.x, PITCH.y + PITCH.height], [PITCH.x + PITCH.width, PITCH.y + PITCH.height]]) {
      ctx.beginPath();
      ctx.arc(corner[0], corner[1], 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      const top = goalCentreY() - GOAL.mouth / 2;
      ctx.fillStyle = PALETTE.net;
      ctx.fillRect(Math.min(gx, gx + dir * GOAL.depth), top, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + dir * (GOAL.depth * i) / 4, top);
        ctx.lineTo(gx + dir * (GOAL.depth * i) / 4, top + GOAL.mouth);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx, top + (GOAL.mouth * i) / 6);
        ctx.lineTo(gx + dir * GOAL.depth, top + (GOAL.mouth * i) / 6);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.post;
      ctx.fillRect(gx - 3, top - 4, 6, 8);
      ctx.fillRect(gx - 3, top + GOAL.mouth - 4, 6, 8);
    }
  }

  function drawPlayers(state) {
    const ordered = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of ordered) {
      const team = TEAMS[player.team];
      const kit = player.role === 'GK' ? team.keeper : team.kit;
      ctx.fillStyle = PALETTE.shadow;
      ctx.beginPath();
      ctx.ellipse(player.x + 2, player.y + 4, player.radius, player.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = kit;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(player.x + player.faceX * (player.radius + 5), player.y + player.faceY * (player.radius + 5));
      ctx.stroke();
      ctx.fillStyle = '#10141c';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.num), player.x, player.y + 0.5);
      if (player === state.controlled && state.phase === 'play') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.radius + 9, -Math.PI / 2, -Math.PI / 2 + (player.stamina / 100) * Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const lift = ball.z * 0.35;
    const scale = 1 + ball.z / 260;
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 3, 8, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 8 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballMark;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 2.6 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - 4.5 * scale, ball.y - lift - 3, 1.4 * scale, 0, Math.PI * 2);
    ctx.arc(ball.x + 4.5 * scale, ball.y - lift + 2, 1.4 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHud(state, screen) {
    const minutes = Math.floor(state.clock / 60);
    const seconds = Math.floor(state.clock % 60);
    const clock = `${minutes}:${String(seconds).padStart(2, '0')}`;
    const cx = VIEW.width / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(cx - 210, 10, 420, 56, 10);
    ctx.fill();
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText('EMBER', cx - 150, 30);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, cx, 30);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText('TIDE', cx + 150, 30);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(clock, cx, 53);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('FLOODLIGHT CUP', cx, 76);
    if (screen === SCREEN_PLAY && state.controlled) {
      const p = state.controlled;
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(18, VIEW.height - 44, 190, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#39424f';
      ctx.fillRect(28, VIEW.height - 33, 120, 7);
      ctx.fillStyle = p.stamina > 30 ? PALETTE.gold : '#e5534b';
      ctx.fillRect(28, VIEW.height - 33, 120 * (p.stamina / 100), 7);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SPRINT', 154, VIEW.height - 29);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('WASD move · SPACE pass · K shoot · SHIFT sprint', VIEW.width - 18, VIEW.height - 29);
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(8,12,22,0.78)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawTitle(state, best) {
    panel(290, 150, 700, 400);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('FLOODLIGHT CUP', 640, 235);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Four-a-side soccer under the lights — two minutes, most goals wins.', 640, 280);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('WASD / arrows — move      SPACE — pass      K — shoot      SHIFT — sprint', 640, 330);
    ctx.fillText('Click the pitch to pass toward that spot. Tackle by running into the carrier.', 640, 360);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press SPACE or click to kick off', 640, 420);
    if (best) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Best result: ${best}`, 640, 460);
    } else {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('EMBER (red) vs TIDE (blue) — first to the final whistle.', 640, 460);
    }
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.lastGoal];
    ctx.textAlign = 'center';
    ctx.fillStyle = team.kit;
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('GOAL!', 640, 320);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`${team.name} score — ${state.score[0]} – ${state.score[1]}`, 640, 370);
  }

  function drawPaused() {
    panel(440, 280, 400, 140);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 335);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Press P or SPACE to resume', 640, 375);
  }

  function drawOver(state, best) {
    panel(340, 170, 600, 380);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('FULL TIME', 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(`EMBER ${state.score[0]} – ${state.score[1]} TIDE`, 640, 315);
    const result = state.score[0] > state.score[1] ? 'EMBER win the cup!' : state.score[0] < state.score[1] ? 'TIDE take it — run it back?' : 'Dead level — a draw under the lights.';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(result, 640, 360);
    if (best) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Best result: ${best}`, 640, 400);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press SPACE to play again', 640, 450);
  }

  function draw(state, screen, best) {
    drawStands(state);
    drawPitch();
    drawGoals();
    drawPlayers(state);
    drawBall(state);
    drawHud(state, screen);
    if (state.phase === 'goal') drawGoalBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw };
}
