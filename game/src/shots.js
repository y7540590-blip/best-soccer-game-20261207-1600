// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the same brain
// that drives the AI players, so the frame is what a short match really looks like
// and the same seed always gives the same frame.

import { MATCH_SECONDS, STEP } from './config.js';
import { decidePlayer } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 3;
const PLAY_SECONDS = 45;
const END_LIMIT_SECONDS = MATCH_SECONDS + 10;
const SAMPLE = STEP;

/** The autopilot's input for the controlled player this step, from the AI brain. */
function autopilotDriver(state) {
  const controlled = state.controlled;
  if (!controlled) return { dir: { x: 0, y: 0 }, pass: false, shoot: false, sprint: false, click: null };
  const decision = decidePlayer(state, controlled);
  return { dir: decision.dir, pass: decision.pass, shoot: decision.shoot, sprint: decision.sprint, click: null };
}

/** The result line the title and full-time screens show ("EMBER 2 – 1 TIDE"). */
function bestLine(state) {
  return `EMBER ${state.score[0]} – ${state.score[1]} TIDE`;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it and the best line to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / SAMPLE; index += 1) {
      world.step(SAMPLE, { dir: { x: 0, y: 0 }, pass: false, shoot: false, sprint: false, click: null }, true);
    }
    return { screen: SCREEN_TITLE, best: '' };
  }
  state.phase = 'play';
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / SAMPLE; index += 1) {
    world.step(SAMPLE, autopilotDriver(state), false);
    if (state.phase === 'over') break;
  }
  if (name === 'play') {
    // Step past a goal celebration if the frame landed on one, so the shot
    // shows open play instead of the banner; at most 20 more seconds.
    for (let extra = 0; state.phase === 'goal' && extra < 20 / SAMPLE; extra += 1) {
      world.step(SAMPLE, autopilotDriver(state), false);
    }
  }
  if (name === 'end' && state.phase !== 'over') {
    state.phase = 'over';
    state.clock = 0;
  }
  return { screen: state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: bestLine(state) };
}
