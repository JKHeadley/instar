#!/usr/bin/env node
/**
 * Build step (CMT-3964): put the tiny entry at dist/cli.js and the full CLI at dist/cli-full.js.
 *
 * tsc compiles src/cli.ts -> dist/cli.js (the full CLI) and src/cliEntry.ts -> dist/cliEntry.js.
 * This step moves the full CLI (and its source map and declarations) to dist/cli-full.*, then
 * copies the entry to dist/cli.js. dist/cli.js stays the bin and the path every caller spawns,
 * including legacy updaters. Idempotent: a dist/cli.js that is already the entry is left alone.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const entry = path.join(dist, 'cliEntry.js');
const cli = path.join(dist, 'cli.js');
const ENTRY_MARK = 'deferPlainUpdaterMigrate';

if (!fs.existsSync(entry)) throw new Error(`install-cli-entry: ${entry} missing (tsc did not emit src/cliEntry.ts)`);
const cliText = fs.readFileSync(cli, 'utf8');
const isEntryAlready = cliText.includes(ENTRY_MARK) && cliText.includes("'./cli-full.js'");

if (!isEntryAlready) {
  // Fresh tsc output: dist/cli.js is the full CLI. Move it and its companions.
  // Rename (not copy-and-delete) so the full CLI's map and declarations move with it.
  for (const ext of ['.js', '.js.map', '.d.ts', '.d.ts.map']) {
    const from = path.join(dist, `cli${ext}`);
    if (!fs.existsSync(from)) continue;
    let text = fs.readFileSync(from, 'utf8');
    if (ext === '.js') text = text.replace(/\/\/# sourceMappingURL=cli\.js\.map\s*$/, '//# sourceMappingURL=cli-full.js.map\n');
    if (ext === '.js.map') text = text.replace(/"file":"cli\.js"/, '"file":"cli-full.js"');
    fs.writeFileSync(from, text);
    fs.renameSync(from, path.join(dist, `cli-full${ext}`));
  }
}

let entryText = fs.readFileSync(entry, 'utf8').replace(/\/\/# sourceMappingURL=cliEntry\.js\.map\s*$/, '');
if (!entryText.startsWith('#!')) entryText = '#!/usr/bin/env node\n' + entryText;
fs.writeFileSync(cli, entryText);
if (!fs.existsSync(path.join(dist, 'cli-full.js'))) throw new Error('install-cli-entry: dist/cli-full.js missing');
// The published package leaves the source maps out. The root .npmignore says so too, but npm does not
// apply it inside a folder that package.json lists. Release builds only: a local dist/ stays pure build output.
if (process.env.INSTAR_RELEASE_BUILD === '1') fs.writeFileSync(path.join(dist, '.npmignore'), '*.js.map\n*.d.ts.map\n');
console.log('[install-cli-entry] dist/cli.js = entry; full CLI at dist/cli-full.js');
