// GRAZELIGHT entry builder: copy game/ and screenshots/ beside this file into the
// output directory, refuse clearly on anything the dossier would refuse, then write
// dossier.json from the vendored make.fun library.

import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const HERE = dirname(fileURLToPath(import.meta.url));

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const INDEX_HTML_MAX_BYTES = 1024 * 1024;
const IMAGE_EXT = /\.(png|jpe?g)$/i;

type GameScan = {
  files: number;
  directories: number;
  bytes: number;
  problems: string[];
};

function outputDir(): string {
  const env = process.env.MAKEFUN_OUTPUT_DIR;
  if (env !== undefined && env.trim() !== '') return resolve(env);
  return resolve('/output');
}

function isImage(bytes: Buffer): 'png' | 'jpeg' | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  return null;
}

/** Walk game/ once, keeping every entry the dossier counts and every cap it would trip. */
function scanGameTree(root: string): GameScan {
  const scan: GameScan = { files: 0, directories: 0, bytes: 0, problems: [] };
  if (!existsSync(root)) {
    scan.problems.push('game/: missing (the entry needs game/index.html)');
    return scan;
  }
  const rootStat = lstatSync(root);
  if (rootStat.isSymbolicLink()) {
    scan.problems.push('game/: a symbolic link, not a directory');
    return scan;
  }
  if (!rootStat.isDirectory()) {
    scan.problems.push('game/: not a directory');
    return scan;
  }

  const walk = (dir: string, prefix: string): void => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      scan.problems.push(`game/${prefix}: cannot be read (${(err as Error).message})`);
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      const full = join(dir, entry.name);
      const pathBytes = Buffer.byteLength(rel, 'utf8');
      if (pathBytes > CAPS.game_path_max_bytes) {
        scan.problems.push(`game/${rel}: path is ${pathBytes} bytes, over the ${CAPS.game_path_max_bytes}-byte cap`);
      }
      if (entry.isSymbolicLink()) {
        scan.problems.push(`game/${rel}: a symbolic link, which the dossier refuses`);
        continue;
      }
      if (entry.isDirectory()) {
        scan.directories += 1;
        walk(full, rel);
        continue;
      }
      if (!entry.isFile()) {
        scan.problems.push(`game/${rel}: not a regular file or directory`);
        continue;
      }
      scan.files += 1;
      let bytes = 0;
      try {
        bytes = statSync(full).size;
      } catch (err) {
        scan.problems.push(`game/${rel}: cannot be read (${(err as Error).message})`);
      }
      scan.bytes += bytes;
      if (rel === 'index.html' && bytes > INDEX_HTML_MAX_BYTES) {
        scan.problems.push(`game/index.html: ${bytes} bytes, over the ${INDEX_HTML_MAX_BYTES}-byte page cap`);
      }
    }
  };

  walk(root, '');
  const entries = scan.files + scan.directories;
  if (entries > CAPS.game_max_files) {
    scan.problems.push(`game/: ${entries} entries, over the ${CAPS.game_max_files}-entry cap`);
  }
  if (scan.bytes > CAPS.game_max_bytes) {
    scan.problems.push(`game/: ${scan.bytes} bytes, over the ${CAPS.game_max_bytes}-byte cap`);
  }
  if (!existsSync(join(root, 'index.html'))) {
    scan.problems.push('game/index.html: missing');
  }
  return scan;
}

/** Check every screenshot the dossier will read: count, size and real image format. */
function scanScreenshots(root: string): string[] {
  const problems: string[] = [];
  if (!existsSync(root)) {
    problems.push('screenshots/: missing (3 or 4 renders are expected)');
    return problems;
  }
  let names: string[];
  try {
    names = readdirSync(root).sort();
  } catch (err) {
    problems.push(`screenshots/: cannot be read (${(err as Error).message})`);
    return problems;
  }
  let images = 0;
  for (const name of names) {
    const full = join(root, name);
    let stat;
    try {
      stat = statSync(full);
    } catch (err) {
      problems.push(`screenshots/${name}: cannot be read (${(err as Error).message})`);
      continue;
    }
    if (!stat.isFile()) {
      problems.push(`screenshots/${name}: not a regular file`);
      continue;
    }
    if (!IMAGE_EXT.test(name)) {
      problems.push(`screenshots/${name}: not a PNG or JPEG name`);
      continue;
    }
    let head: Buffer;
    try {
      head = readFileSync(full).subarray(0, 12);
    } catch (err) {
      problems.push(`screenshots/${name}: cannot be read (${(err as Error).message})`);
      continue;
    }
    if (isImage(head) === null) {
      problems.push(`screenshots/${name}: neither PNG nor JPEG by content`);
      continue;
    }
    images += 1;
    if (stat.size > CAPS.screenshots.max_bytes) {
      problems.push(`screenshots/${name}: ${stat.size} bytes, over the ${CAPS.screenshots.max_bytes}-byte cap`);
    }
  }
  if (images === 0) problems.push('screenshots/: no PNG or JPEG image');
  if (images > CAPS.screenshots.max) {
    problems.push(`screenshots/: ${images} images, over the ${CAPS.screenshots.max}-image cap`);
  }
  return problems;
}

function resetDir(path: string): void {
  if (existsSync(path)) rmSync(path, { recursive: true, force: true });
  mkdirSync(path, { recursive: true });
}

function main(): void {
  const out = outputDir();
  const srcGame = join(HERE, 'game');
  const srcShots = join(HERE, 'screenshots');

  if (out === resolve('/') || out === resolve(HERE)) {
    console.error(`refusing to write into ${out}`);
    process.exit(1);
  }
  for (const origin of [srcGame, srcShots]) {
    const rel = relative(origin, out);
    if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) {
      console.error(`refusing to write into ${out}: it sits inside ${origin}`);
      process.exit(1);
    }
  }

  if (!existsSync(srcGame)) {
    console.error('no game/ beside main.ts');
    process.exit(1);
  }

  mkdirSync(out, { recursive: true });
  const dstGame = join(out, 'game');
  const dstShots = join(out, 'screenshots');
  resetDir(dstGame);
  resetDir(dstShots);

  // copyFileSync tree copies: keep permissions simple, never follow a symlink from the entry
  const copyTree = (from: string, to: string): void => {
    for (const entry of readdirSync(from, { withFileTypes: true })) {
      const src = join(from, entry.name);
      const dst = join(to, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(`symbolic link in entry: ${src}`);
      }
      if (entry.isDirectory()) {
        mkdirSync(dst, { recursive: true });
        copyTree(src, dst);
      } else if (entry.isFile()) {
        copyFileSync(src, dst);
      } else {
        throw new Error(`special file in entry: ${src}`);
      }
    }
  };

  try {
    copyTree(srcGame, dstGame);
    if (existsSync(srcShots)) copyTree(srcShots, dstShots);
  } catch (err) {
    console.error(String((err as Error).message ?? err));
    process.exit(1);
  }

  const scan = scanGameTree(dstGame);
  const problems = [...scan.problems, ...scanScreenshots(dstShots)];

  let dossier: Uint8Array | null = null;
  try {
    dossier = buildDossier(out, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      problems.push(err.message);
    } else {
      problems.push(String((err as Error).message ?? err));
    }
  }

  if (problems.length > 0 || dossier === null) {
    console.error(`GRAZELIGHT entry refused (${problems.length} problem${problems.length === 1 ? '' : 's'}):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }

  writeFileSync(join(out, 'dossier.json'), dossier);
  const shotNames = readdirSync(dstShots).filter((name) => IMAGE_EXT.test(name)).sort();
  let shotBytes = 0;
  for (const name of shotNames) shotBytes += statSync(join(dstShots, name)).size;
  console.log(`GRAZELIGHT entry written to ${out}`);
  console.log(`  game/: ${scan.files} files, ${scan.directories} directories, ${scan.bytes} bytes`);
  console.log(`  screenshots/: ${shotNames.length} images (${shotNames.join(', ')}), ${shotBytes} bytes`);
  console.log(`  dossier.json: ${dossier.length} bytes`);
}

main();
