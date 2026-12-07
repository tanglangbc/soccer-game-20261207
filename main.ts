// Sunset Strikers — the hand-in program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file to /output and
// writes /output/dossier.json with buildDossier from the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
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
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in
// all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(preCheckReport(out));
  process.exitCode = 1;
}

// A short pre-check of the same caps, so a local run names the offending
// file instead of only buildDossier's first refusal.
function preCheckReport(dir: string): string {
  const lines: string[] = [];
  const walk = (path: string, rel: string): { files: number; bytes: number } => {
    let files = 0;
    let bytes = 0;
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, entry.name);
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        const sub = walk(child, childRel);
        files += sub.files;
        bytes += sub.bytes;
      } else if (entry.isFile()) {
        files += 1;
        bytes += lstatSync(child).size;
        if (Buffer.byteLength(childRel) > 1000) lines.push(`  game/${childRel} is a path over 1000 bytes`);
      } else {
        lines.push(`  game/${childRel} is not a plain file`);
      }
    }
    return { files, bytes };
  };
  try {
    const game = walk(join(dir, 'game'), '');
    if (game.files > 993) lines.push(`  game/ has ${game.files} files (max 993)`);
    if (game.bytes > 50331648) lines.push(`  game/ is ${game.bytes} bytes (max 50331648)`);
  } catch {
    lines.push('  game/ cannot be read');
  }
  try {
    const shots = readdirSync(join(dir, 'screenshots'), { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) lines.push('  screenshots/ holds no image');
    if (shots.length > 4) lines.push(`  screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(dir, 'screenshots', name)).size;
      if (size > 262144) lines.push(`  screenshots/${name} is ${size} bytes (max 262144)`);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) lines.push(`  screenshots/${name}: bad name`);
    }
  } catch {
    lines.push('  screenshots/ cannot be read');
  }
  return lines.length > 0 ? lines.join('\n') : '  (pre-check found nothing else wrong)';
}
