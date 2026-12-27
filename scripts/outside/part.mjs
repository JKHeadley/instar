#!/usr/bin/env node
// part.mjs PART PARTS TOOLS OUT: runs one part of the test files named in OUT/files.txt, in the current checkout, and writes OUT/part.json.
// Only for a machine of .github/workflows/outside-tests.yml, which takes this file from main, never from the tested change.
// Red tests are an answer (exit 0); a kind of test without a report is none (exit 1).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LANES = [
  { name: 'unit', config: 'vitest.config.ts', workers: '2', is: (f) => /^tests\/(unit|real-world-state)\/.*\.test\.ts$/.test(f) },
  { name: 'integration', config: 'vitest.integration.config.ts', workers: '1', is: (f) => /^tests\/integration\/.*\.test\.ts$/.test(f) },
  { name: 'e2e', config: 'vitest.e2e.config.ts', workers: '1', is: (f) => /^tests\/e2e\/.*\.test\.ts$/.test(f) },
];

/** The files of one part: every part works out the same split, so no file is in two and none is left out. */
export function partFiles(files, home, part, parts) {
  const stays = new Set(home);
  return LANES.map(({ name, is }) => ({ lane: name, files: files.filter((f) => is(f) && !stays.has(f)).sort().filter((_, i) => i % parts === part - 1) }));
}

async function main([part, parts, tools, out]) {
  const files = fs.readFileSync(path.join(out, 'files.txt'), 'utf8').split('\n');
  const lanes = {};
  await Promise.all(partFiles(files, JSON.parse(process.env.HOME_FILES), Number(part), Number(parts)).map(async ({ lane, files }) => {
    if (!files.length) return;
    const { config, workers } = LANES.find((l) => l.name === lane);
    const report = path.join(out, `${lane}.json`);
    const errors = path.join(out, `${lane}.errors`);
    const start = Date.now();
    const child = spawn('node_modules/.bin/vitest', ['run', '--config', config, '--allowOnly=false', '--reporter=json', `--outputFile=${report}`,
      `--reporter=${path.join(tools, 'unhandledErrorsReporter.ts')}`, ...files], {
      stdio: ['ignore', fs.openSync(path.join(out, `${lane}.log`), 'w'), 'inherit'],
      env: { ...process.env, INSTAR_TEST_WORKERS: workers, LOCAL_VERIFY_UNHANDLED_ERRORS_FILE: errors,
        TMPDIR: fs.mkdtempSync('/tmp/lv-'), TMUX_TMPDIR: fs.mkdtempSync('/tmp/lx-') },
    });
    const exitCode = await new Promise((done, fail) => { child.once('error', fail); child.once('exit', (code) => done(code)); });
    if (exitCode !== 0 && exitCode !== 1) throw new Error(`${lane} ended with ${exitCode}`);
    lanes[lane] = { exitCode, seconds: (Date.now() - start) / 1000, json: JSON.parse(fs.readFileSync(report, 'utf8')),
      unhandledErrors: JSON.parse(fs.readFileSync(errors, 'utf8')).unhandledErrors };
  }));
  fs.writeFileSync(path.join(out, 'part.json'), JSON.stringify({ part: Number(part), tree: process.env.TREE, node: process.version, root: process.cwd(), lanes }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e); process.exit(1); });
}
