// Is the live site this code? Reads which commit the site says it was built from, builds that same
// commit here, and compares every file.
//
//   node scripts/check-live.mjs                 the live site
//   node scripts/check-live.mjs <address>       another copy of it
//
// Needs Node 22 or newer, git, and the whole repository (not a zip). Nothing is sent anywhere.
// It can't check builds older than ARISE_BUILT in vite.config.ts: those always carry a new time.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

const site = (process.argv[2] || 'https://abyyworld.github.io/arise/').replace(/\/*$/, '/');
const get = async (file) => {
  const res = await fetch(site + file, { cache: 'no-store' });
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
};
// A source map (for debugging, never run) names two files by how deep this folder is: that's not a
// difference in the code.
const plain = (name, bytes) => (name.endsWith('.map') ? Buffer.from(bytes.toString().replace(/"(?:\.\.\/)+/g, '"')) : bytes);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const run = (cmd, args, cwd, env = {}) => execFileSync(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

const live = JSON.parse((await get('version.json'))?.toString() || 'null');
// Both come from the site, so they're checked before they're used.
if (!live || !/^[0-9a-f]{7,40}$/.test(live.commit) || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(live.built)) throw new Error(`${site} doesn't say which version it is.`);
console.log(`The site says: version ${live.version}, commit ${live.commit}, built ${live.built}.`);

const root = execFileSync('git', ['rev-parse', '--show-toplevel']).toString().trim();
const work = join(mkdtempSync(join(tmpdir(), 'arise-check-')), 'arise');
run('git', ['worktree', 'add', '--detach', work, live.commit], root);
try {
  console.log('Building that commit here. This takes a few minutes.');
  run('npm', ['ci'], work);
  run('npm', ['run', 'build'], work, { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'abyyworld/arise', ARISE_BUILT: live.built });
  const dist = join(work, 'dist');
  const files = walk(dist);
  const wrong = [];
  const left = [...files];
  const next = async () => {
    for (let path; (path = left.pop()); ) {
      const name = relative(dist, path).split(sep).join('/');
      const there = await get(name);
      if (!there || hash(plain(name, there)) !== hash(plain(name, readFileSync(path)))) wrong.push(`${name}${there ? '' : ' (not on the site)'}`);
    }
  };
  await Promise.all(Array.from({ length: 8 }, next));
  if (wrong.length) {
    console.log(`NOT the same: ${wrong.length} of ${files.length} files.\n  ${wrong.sort().join('\n  ')}`);
    process.exitCode = 1;
  } else console.log(`The same: all ${files.length} files match this code.`);
} finally {
  run('git', ['worktree', 'remove', '--force', work], root);
  rmSync(join(work, '..'), { recursive: true, force: true });
}
