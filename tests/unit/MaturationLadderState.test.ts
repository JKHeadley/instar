/** The ladder's saved state file (docs/specs/gap-fix-ladder-truth.md section 2.2). */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadLadderState, saveLadderState, MAX_STATE_RECORDS, LADDER_STATE_SCHEMA } from '../../src/monitoring/MaturationLadderState.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const roots: string[] = [];
afterEach(() => { for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: 'MaturationLadderState.test' }); });
const fileIn = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ladder-state-')); roots.push(d); return path.join(d, 'state', 'maturation-ladder-state.json'); };

describe('the ladder state file', () => {
  it('round-trips, keeping only registry ids', () => {
    const f = fileIn();
    const features = new Map([['a', { rung: 'dark', noEvidenceSince: 5, raisedAt: { silent: 7 } }], ['gone', { rung: 'fleet' }]]);
    saveLadderState(f, 9, features, new Set(['a']));
    const loaded = loadLadderState(f);
    expect(loaded.status).toBe('loaded');
    if (loaded.status !== 'loaded') return;
    expect(loaded.stamp).toBe(9);
    expect([...loaded.features.keys()]).toEqual(['a']);
    expect(loaded.features.get('a')).toEqual({ rung: 'dark', noEvidenceSince: 5, raisedAt: { silent: 7 } });
  });
  it('absent, corrupt and wrong-shape files are told apart', () => {
    const f = fileIn();
    expect(loadLadderState(f).status).toBe('absent');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, '{nope');
    expect(loadLadderState(f)).toEqual({ status: 'corrupt', reason: 'invalid-json' });
    fs.writeFileSync(f, JSON.stringify({ schema: 'other', stamp: 1, features: {} }));
    expect(loadLadderState(f)).toEqual({ status: 'corrupt', reason: 'shape' });
  });
  it('drops malformed fields rather than trusting them', () => {
    const f = fileIn();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify({ schema: LADDER_STATE_SCHEMA, stamp: 1, features: { a: { rung: 3, noEvidenceSince: 'x', lastRunAt: 4 }, b: 'junk' } }));
    const loaded = loadLadderState(f);
    if (loaded.status !== 'loaded') throw new Error(loaded.status);
    expect(loaded.features.get('a')).toEqual({ lastRunAt: 4 });
    expect(loaded.features.has('b')).toBe(false);
  });
  it('refuses a write past the record bound instead of trimming', () => {
    const f = fileIn();
    const many = new Map(Array.from({ length: MAX_STATE_RECORDS + 1 }, (_, i) => [`f${i}`, {}] as const));
    expect(() => saveLadderState(f, 1, many, new Set(many.keys()))).toThrow(/over-bound/);
    expect(fs.existsSync(f)).toBe(false);
  });
});
