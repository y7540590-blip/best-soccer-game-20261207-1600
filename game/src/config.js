// Every tuning number and colour in one place. The pitch is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.
// Home (EMBER, red) defends the left goal and attacks right; away (TIDE, blue) the reverse.

export const VIEW = { width: 1280, height: 720 };

export const PITCH = { x: 90, y: 80, width: 1100, height: 560 };
export const GOAL = { mouth: 150, depth: 30 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of game time. */
export const MATCH_SECONDS = 120;

/** Seconds the goal celebration lasts before the conceding team kicks off again. */
export const GOAL_PAUSE = 2.8;

export const PLAYER = {
  radius: 13,
  speed: 250,
  sprint: 335,
  staminaMax: 100,
  staminaDrain: 26,
  staminaRegen: 14,
  tackleRange: 26,
  tackleCooldown: 1.2,
};

export const BALL = {
  radius: 8,
  friction: 1.1,
  passSpeed: 560,
  shootSpeed: 820,
  // Shots rise only a little, so they stay low enough for a keeper on the line
  // to catch them; a high ball (z > 16) cannot be trapped at all.
  shootRise: 140,
  trapSpeed: 620,
  trapPassSpeed: 700,
  blockDamp: 0.3,
  gravity: 900,
};

export const TEAMS = [
  { name: 'EMBER', short: 'EMB', kit: '#ff5a3c', trim: '#ffd23e', keeper: '#f2c94c' },
  { name: 'TIDE', short: 'TID', kit: '#2fa8ff', trim: '#eaf6ff', keeper: '#7be495' },
];

/**
 * Formation anchors, as fractions of the pitch (0..1 across, 0..1 down), per role.
 * The rows are staggered so the two teams never share a spot: the away team mirrors
 * both across and down (fy -> 1 - fy) in anchorFor/setupKickoff, so a kickoff
 * forward is never stood on by the opposing defender.
 */
export const FORMATION = {
  GK: [0.04, 0.5],
  DF: [0.28, 0.68],
  MF: [0.5, 0.32],
  FW: [0.72, 0.55],
};
export const ROLES = ['GK', 'DF', 'MF', 'FW'];

export const PALETTE = {
  stands: '#0c1424',
  crowdDark: '#1c2a44',
  grassA: '#2e8b57',
  grassB: '#2a7d4f',
  line: 'rgba(255,255,255,0.85)',
  post: '#f4f6f8',
  net: 'rgba(255,255,255,0.35)',
  ball: '#f8f9fa',
  ballMark: '#22262b',
  panel: 'rgba(8,12,22,0.82)',
  text: '#eef1f5',
  muted: '#aab3c2',
  gold: '#ffd23e',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'floodlight-cup.best';

/** Fixed seed for the crowd dots, so every render of the stands looks the same. */
export const CROWD_SEED = 20261208;
