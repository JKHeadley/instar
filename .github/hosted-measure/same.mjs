// same.mjs OUT: every case of both ways side by side. Exit 0 = the same files, cases and results; 1 = something differs or is missing.
import fs from 'node:fs';
const out = process.argv[2]; let files = 0, cases = 0, bad = 0;
const read = (arm, kind) => {
  let j; try { j = JSON.parse(fs.readFileSync(`${out}/${arm}/${kind}.json`, 'utf8')); } catch { return null; }
  const m = new Map();
  for (const t of j.testResults) {
    const f = 'tests/' + t.name.split('/tests/').slice(1).join('/tests/'); if (!m.has(f)) m.set(f, new Map());
    const c = m.get(f); c.set('(the file)', [t.status]);
    for (const a of t.assertionResults) c.set(a.fullName, [...(c.get(a.fullName) ?? []), a.status].sort());
  }
  return m;
};
for (const kind of ['unit', 'integration', 'e2e']) {
  const want = fs.readFileSync(`${out}/lists/${kind}.list`, 'utf8').split('\n').filter(Boolean); if (!want.length) continue;
  const off = read('off', kind), on = read('on', kind);
  if (!off || !on) { bad++; console.log('NO REPORT', kind, off ? '' : 'off', on ? '' : 'on'); continue; }
  for (const f of new Set([...want, ...off.keys(), ...on.keys()])) {
    files++; const a = off.get(f), b = on.get(f);
    if (!a || !b) { bad++; console.log('FILE', f, 'missing', a ? '' : 'off', b ? '' : 'on'); continue; }
    for (const n of new Set([...a.keys(), ...b.keys()])) {
      if (n !== '(the file)') cases += a.get(n)?.length ?? 0;
      if (JSON.stringify(a.get(n)) !== JSON.stringify(b.get(n))) { bad++; console.log('FILE', f, '|', n, '| without', a.get(n) ?? 'none', '| with', b.get(n) ?? 'none'); }
    }
  }
}
console.log(`${files} files, ${cases} cases, ${bad} differences`); process.exit(bad ? 1 : 0);
