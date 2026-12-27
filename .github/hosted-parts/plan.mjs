// plan.mjs PARTS PART OUTDIR: which test files this machine runs. Every machine works out the same plan from the
// commit's own file list, so the parts together are the whole set and no file is in two parts.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KINDS = {
  unit: (f) => /^tests\/(unit|real-world-state)\/.*\.test\.ts$/.test(f),
  integration: (f) => /^tests\/integration\/.*\.test\.ts$/.test(f),
  e2e: (f) => /^tests\/e2e\/.*\.test\.ts$/.test(f),
};

export function plan(parts, secs) {
  const files = execFileSync('git', ['ls-files', 'tests'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n');
  const out = Array.from({ length: parts }, () => ({ unit: [], integration: [], e2e: [] }));
  for (const [kind, is] of Object.entries(KINDS)) {
    const load = new Array(parts).fill(0);
    const mine = files.filter(is).map((f) => [secs[f] ?? 2, f]).sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
    for (const [s, f] of mine) {
      const i = load.indexOf(Math.min(...load));
      load[i] += s;
      out[i][kind].push(f);
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [parts, part, dir] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
  const secs = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'secs.json'), 'utf8'));
  const p = plan(parts, secs)[part - 1];
  // The unit tests end first and leave two workers idle; every fifth file of the other two kinds waits for them.
  for (const kind of ['integration', 'e2e']) {
    p[`${kind}-late`] = p[kind].filter((_, i) => i % 5 === 4);
    p[kind] = p[kind].filter((_, i) => i % 5 !== 4);
  }
  for (const [kind, files] of Object.entries(p)) {
    fs.writeFileSync(path.join(dir, `${kind}.list`), files.join('\n') + '\n');
    console.log(kind, files.length, 'files,', Math.round(files.reduce((n, f) => n + (secs[f] ?? 2), 0)), 's one at a time');
  }
}
