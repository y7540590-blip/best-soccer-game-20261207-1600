// Floodlight Cup's hand-in program (Node 22, standard library only): it copies the
// game's static files and the screenshots beside this file into /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun
// library. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's caps: text_max_bytes shapes the dossier's bytes; the rest refuse an
// entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files in all, or a path under game/
// over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; the hints below name the likeliest
  // ones so a local run tells you what to fix before you submit. The grader keeps
  // a run's output from you, so a local run (above) is where you read this.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const hint of dossierHints(out)) console.error(`  ${hint}`);
  process.exitCode = 1;
}

// The likeliest reasons buildDossier refused, one line each: a screenshot over its
// cap or with a bad name, a missing index.html, or game/ over its file or byte cap.
// It reads only directory listings and file sizes, never file contents.
function dossierHints(dir: string): string[] {
  const hints: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  } catch {
    hints.push('dossier: screenshots/ is missing or cannot be read (it holds your screenshots, the first by name the cover)');
  }
  if (shots.length === 0) hints.push('dossier: screenshots/ holds no image');
  if (shots.length > 4) hints.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      hints.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(join(shotsDir, name)).size;
    if (bytes > 262144) hints.push(`dossier cap: screenshots/${name} is ${bytes.toLocaleString('en-US')} bytes (max 262,144)`);
  }
  const gameDir = join(dir, 'game');
  let entries = 0;
  let totalBytes = 0;
  let indexBytes = -1;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing: { name: string; isDirectory: () => boolean; isFile: () => boolean }[];
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true }) as never;
    } catch {
      hints.push(`dossier: game/${rel === '' ? '' : `${rel}/`} cannot be read`);
      break;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) {
        const size = lstatSync(join(gameDir, path)).size;
        totalBytes += size;
        if (path === 'index.html') indexBytes = size;
      } else {
        hints.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  }
  if (indexBytes === -1) hints.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (indexBytes > 1048576) hints.push(`dossier cap: game/index.html is ${indexBytes.toLocaleString('en-US')} bytes (max 1,048,576)`);
  if (entries > 993) hints.push(`dossier cap: game/ has ${entries.toLocaleString('en-US')} files and directories (max 993)`);
  if (totalBytes > 50331648) hints.push(`dossier cap: game/'s files come to ${totalBytes.toLocaleString('en-US')} bytes (max 50,331,648)`);
  return hints;
}
