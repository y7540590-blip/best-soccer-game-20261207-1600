// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The match moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BLOCK, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_STEAL } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

const IDLE_DRIVER = { dir: { x: 0, y: 0 }, pass: false, shoot: false, sprint: false, click: null };

function readBest() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
    if (saved && typeof saved.goals === 'number' && typeof saved.line === 'string') return saved;
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
  return { goals: 0, line: '' };
}

function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify({ goals: score[0], line: `EMBER ${score[0]} – ${score[1]} TIDE` }));
  } catch {
    // Storage can be off: the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  // Actions read once per frame, so several fixed steps in one frame share one press.
  let pendingActions = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    world.reset();
    world.state.phase = SCREEN_PLAY;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Two minutes, most goals wins.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    if (world.state.score[0] > best.goals) {
      best = { goals: world.state.score[0], line: `EMBER ${world.state.score[0]} – ${world.state.score[1]} TIDE` };
      saveBest(world.state.score);
    }
    announce(`Full time. EMBER ${world.state.score[0]}, TIDE ${world.state.score[1]}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    pendingActions |= actions;
    const clicked = input.hasClick();
    if ((actions & ACTION_CONFIRM || clicked) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.click();
      startMatch();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function playSounds(events) {
    if (events & EVENT_GOAL) audio.cheer();
    else if (events & EVENT_OVER) audio.whistle(true);
    else if (events & EVENT_KICK) audio.kick(0.6);
    else if (events & EVENT_STEAL) audio.kick(0.25);
    else if (events & EVENT_BLOCK) audio.kick(0.15);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, IDLE_DRIVER, true);
      return;
    }
    const driver = {
      dir: input.direction(),
      sprint: input.sprinting(),
      pass: Boolean(pendingActions & ACTION_PASS),
      shoot: Boolean(pendingActions & ACTION_SHOOT),
      click: input.takeClick(),
    };
    pendingActions = 0;
    const events = world.step(STEP, driver, false);
    playSounds(events);
    if (events & EVENT_OVER) endMatch();
    else if (events & EVENT_GOAL) announce(`Goal! EMBER ${world.state.score[0]}, TIDE ${world.state.score[1]}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best.line);
  }

  // Leaving the tab pauses a running match rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Floodlight Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
