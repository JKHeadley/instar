// join.mjs PARTS DIR: proof that every test file of the commit ran exactly once, and what was red.
import fs from 'node:fs';
import path from 'node:path';
import { plan } from './plan.mjs';

const [parts, dir] = [Number(process.argv[2]), process.argv[3]];
const secs = JSON.parse(fs.readFileSync(new URL('./secs.json', import.meta.url), 'utf8'));
const want = new Set(plan(parts, secs).flatMap((p) => Object.values(p).flat()));
const seen = new Map();
const red = [];
const missing = [];
const cases = { passed: 0, failed: 0, skipped: 0 };
const perFile = {};
for (let i = 1; i <= parts; i++) {
  for (const kind of ['unit', 'integration', 'e2e', 'integration-late', 'e2e-late']) {
    const file = path.join(dir, `part-${i}`, `${kind}.json`);
    if (!fs.existsSync(file)) { missing.push(`part-${i} ${kind}`); continue; }
    for (const t of JSON.parse(fs.readFileSync(file, 'utf8')).testResults) {
      const f = t.name.slice(t.name.indexOf('/tests/') + 1);
      seen.set(f, (seen.get(f) ?? 0) + 1);
      const c = { passed: 0, failed: 0, skipped: 0 };
      for (const a of t.assertionResults) {
        const k = a.status === 'passed' || a.status === 'failed' ? a.status : 'skipped';
        c[k]++; cases[k]++;
        if (k === 'failed') red.push(`${f} :: ${a.fullName} :: ${(a.failureMessages?.[0] ?? '').split('\n')[0].slice(0, 200)}`);
      }
      if (t.status === 'failed' && c.failed === 0) red.push(`${f} :: whole file :: ${(t.message ?? '').split('\n')[0].slice(0, 200)}`);
      perFile[f] = { ...c, ms: Math.round(t.endTime - t.startTime), part: i };
    }
  }
}
const never = [...want].filter((f) => !seen.has(f));
const twice = [...seen].filter(([, k]) => k > 1).map(([f]) => f);
const foreign = [...seen.keys()].filter((f) => !want.has(f));
fs.writeFileSync('joined.json', JSON.stringify({ perFile, missing, never, twice, foreign, red, cases }));
console.log(JSON.stringify({ wanted: want.size, ran: seen.size, missing, never, twice, foreign, cases, red: red.length }, null, 1));
for (const r of red.slice(0, 200)) console.log('RED', r);
process.exit(missing.length || never.length || twice.length || foreign.length || red.length ? 1 : 0);
