/**
 * The ratchet (docs/specs/feature-maturation-ladder.md §2): a switched-off
 * feature with no ladder fails the build. Derived from code, with no baseline
 * file, so it cannot be satisfied by leaving a flag out of a list.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseLadderRegistry, type LadderEntry } from '../../src/monitoring/MaturationLadder.js';
import { maturationUniverse } from '../../src/monitoring/maturationUniverse.js';
import { readShippedRegistry } from '../../src/monitoring/MaturationLadderService.js';

function entries(): LadderEntry[] {
  const parsed = parseLadderRegistry(readShippedRegistry());
  if (!parsed.ok) throw new Error(`shipped registry invalid: ${parsed.reason}`);
  return parsed.registry.entries;
}
const strip = (p: string) => p.replace(/\.(enabled|dryRun)$/, '');

/** Every `path.join(<state or project folder>, …, 'logs', 'x.jsonl')` in the source, as a path below the agent home. */
function writtenLogs(): Set<string> {
  const out = new Set<string>();
  const files = (fs.readdirSync('src', { recursive: true }) as string[]).filter(f => f.endsWith('.ts'));
  for (const source of files) {
    for (const m of fs.readFileSync(path.join('src', source), 'utf-8').matchAll(/path\.join\(([^()]*?\.jsonl')\s*\)/g)) {
      const [root, ...rest] = m[1].split(',').map(a => a.trim());
      const home = /(^|\.)(stateDir|stateRoot)!?$/.test(root) ? '.instar' : /(^|\.|_)projectDir!?$/.test(root) ? '' : null;
      if (home === null || rest.some(a => !/^'[^']*'$/.test(a))) continue;
      const file = path.posix.join(home, ...rest.map(a => a.slice(1, -1)));
      if (path.posix.basename(path.posix.dirname(file)) === 'logs') out.add(file);
    }
  }
  return out;
}

describe('the shipped ladder registry', () => {
  const list = entries();
  const known = new Set(list.flatMap(e => [e.id, strip(e.flag?.path ?? e.id), ...e.aliases.map(strip)]));

  it('records the outstanding rollout conditions for usage, decision attribution and ownership', () => {
    const moves = new Map(list.map(entry => [entry.id, entry.rungs.fleet?.advance]));
    for (const id of ['usage.ledger', 'provenance.uniformSeam', 'multiMachine.ownershipFollowsLiveWork']) {
      expect(moves.get(id), id).toMatchObject({ kind: 'owner-driver', driver: expect.stringMatching(/\S/) });
    }
    expect(moves.get('usage.ledger.servedAccount')).toEqual({ kind: 'code' });
  });

  it('covers every switched-off feature in the code', () => {
    const missing = maturationUniverse().filter(m => !known.has(m.path)).map(m => m.path);
    expect(missing, `add an entry to src/data/feature-ladders.json for: ${missing.join(', ')}`).toEqual([]);
  });

  it('marks everything dark-for-everyone and load-bearing as sensitive', () => {
    const bySensitive = new Map(list.flatMap(e => [e.id, strip(e.flag?.path ?? e.id), ...e.aliases.map(strip)].map(k => [k, e.risk] as const)));
    const wrong = maturationUniverse().filter(m => m.mustBeSensitive && bySensitive.get(m.path) === 'standard').map(m => m.path);
    expect(wrong).toEqual([]);
  });

  it('keeps every ladder entry on a fleet rung unless it composes or retires', () => {
    const bad = list.filter(e => e.disposition === 'ladder' && e.final === 'default-on' && !e.rungs.fleet).map(e => e.id);
    expect(bad).toEqual([]);
  });

  it('every spec that names a ladder names a real entry', () => {
    const specs = path.resolve('docs/specs');
    const ids = new Set(list.map(e => e.id));
    const dangling: string[] = [];
    for (const name of fs.readdirSync(specs)) {
      if (!name.endsWith('.md')) continue;
      const m = fs.readFileSync(path.join(specs, name), 'utf-8').match(/^\s*[-*+]\s+\*\*ladder:\*\*\s+(.+?)\s*$/im);
      // A spec with no flag says so with its reason; anything else must be a real entry.
      if (m && !ids.has(m[1]) && !/^not applicable: \S/.test(m[1])) dangling.push(`${name} → ${m[1]}`);
    }
    expect(dangling).toEqual([]);
  });

  it('a spec with no flag can say not applicable, but only with a reason', () => {
    const allowed = (v: string) => /^not applicable: \S/.test(v);
    expect(allowed('not applicable: no flag.')).toBe(true);
    expect(allowed('not applicable')).toBe(false);
    expect(allowed('not applicable: ')).toBe(false);
  });

  it('never looks for a log in another folder than the one it is written to', () => {
    const written = [...writtenLogs()];
    const named = new Set(list.flatMap(e => Object.values(e.rungs).flatMap(r => r!.metrics))
      .filter(m => m.source === 'jsonl-log').map(m => (m.ref as { file: string }).file));
    // A log whose writer builds its path in several lines is not found here, and nothing is said about it.
    const elsewhere = [...named].flatMap(file => {
      const found = written.filter(w => path.posix.basename(w) === path.posix.basename(file));
      return found.length > 0 && !found.includes(file) ? [`${file} is written to ${found.join(', ')}`] : [];
    });
    expect(elsewhere).toEqual([]);
  });

  it('counts only words the resume queue writes to its log', () => {
    const source = fs.readFileSync('src/monitoring/ResumeQueue.ts', 'utf-8');
    const counted = Object.values(list.find(e => e.id === 'monitoring.resumeQueue')!.rungs)
      .flatMap(r => r!.metrics).map(m => String((m.ref as { where?: { event?: unknown } }).where?.event));
    expect(counted.length).toBeGreaterThan(0);
    expect(counted.filter(word => !source.includes(`event: '${word}'`))).toEqual([]);
  });

  it('every open condition names a design file that says so', () => {
    const plain = (s: string) => s.replace(/\s+/g, ' ');
    const wrong: string[] = [];
    for (const e of list) for (const rung of Object.values(e.rungs)) {
      const c = rung.openCondition;
      if (!c) continue;
      const [file, at] = c.source.split(':');
      const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : '';
      if (text.split('\n').length < Number(at?.split('-')[0]) || (c.quote && !plain(text).includes(plain(c.quote)))) wrong.push(`${e.id} → ${c.source}`);
    }
    expect(wrong, 'the design no longer says this: read it again, then correct or remove the condition').toEqual([]);
  });

  it('ships in the package', () => {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf-8')) as { files: string[] };
    expect(pkg.files).toContain('src/data');
  });

  it('keeps remote recovery dark until reviewed two-host qualification and a development proof soak',()=>{
    const recovery=list.find(entry=>entry.id==='multiMachine.serverDownRecovery')!;
    expect(recovery.risk).toBe('sensitive');expect(recovery.disposition).toBe('ladder');
    expect(recovery.subject).toBe('server-down-remote-recovery');
    expect(recovery.rungs['dev-agent-live']!.metrics.some(metric=>metric.id==='two-host-matrix'&&metric.threshold>=1)).toBe(true);
    expect(recovery.rungs.fleet!.soakDays).toBeGreaterThanOrEqual(2);
    expect(recovery.rungs.fleet!.metrics.some(metric=>metric.id==='development-soak-reviewed'&&metric.role==='quality')).toBe(true);
    expect(recovery.rungs.fleet!.advance.kind).toBe('code');
    expect(recovery.tracking.plan).toContain('Historical disposable receipts are not production enrollment or soak');
  });
});
