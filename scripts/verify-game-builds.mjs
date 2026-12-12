#!/usr/bin/env node
/** Rebuild every registered game twice and record reproducible single-file hashes. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(process.cwd());
const games = join(root, 'games');
const targets = readdirSync(games, { withFileTypes: true })
  .filter(d => d.isDirectory() && !d.name.startsWith('_') && !d.name.startsWith('.'))
  .map(d => d.name).sort()
  .filter(name => existsSync(join(games, name, 'game.json')) && existsSync(join(games, name, 'package.json')));
const results = [];
for (const name of targets) {
  const cwd = join(games, name);
  const manifest = JSON.parse(readFileSync(join(cwd, 'game.json'), 'utf8'));
  const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'));
  if (manifest.version !== '2.0.0' || pkg.version !== '2.0.0') throw new Error(`${name}: expected v2.0.0 manifests`);
  const hashes = [];
  for (let pass = 1; pass <= 2; pass++) {
    console.log(`\n[${results.length + 1}/${targets.length}] ${name}: build ${pass}/2`);
    const result = spawnSync('npm', ['run', 'build'], { cwd, stdio: 'inherit', env: process.env });
    if (result.error || result.status !== 0) throw new Error(`${name}: build ${pass} failed`, { cause: result.error });
    const html = readFileSync(join(cwd, 'dist/index.html'));
    // Vite single-file output must not depend on emitted JS or CSS chunks.
    if (/<script\b[^>]*\bsrc=["'][^"']+\.js(?:[?"'])/i.test(html.toString()) || /<link\b[^>]*href=["'][^"']+\.css(?:[?"'])/i.test(html.toString())) {
      throw new Error(`${name}: external JavaScript or CSS found in dist/index.html`);
    }
    hashes.push(createHash('sha256').update(html).digest('hex'));
  }
  if (hashes[0] !== hashes[1]) throw new Error(`${name}: non-reproducible build (${hashes.join(' != ')})`);
  results.push({ game: name, version: pkg.version, sha256: hashes[0], bytes: readFileSync(join(cwd, 'dist/index.html')).length, consecutiveBuilds: 2 });
  console.log(`MATCH ${name}: ${hashes[0]}`);
}
mkdirSync(join(root, 'docs'), { recursive: true });
writeFileSync(join(root, 'docs/v2-build-verification.json'), JSON.stringify({ algorithm: 'sha256', gamesVerified: results.length, results }, null, 2) + '\n');
console.log(`\nAll ${results.length} game builds are reproducible. See docs/v2-build-verification.json.`);
