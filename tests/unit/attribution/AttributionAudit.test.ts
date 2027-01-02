import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttributionAudit, AUDIT_BUDGET, splitBlocks, type AuditDeps, type AuditRetry } from '../../../src/core/attribution/AttributionAudit.js';
import { AttributionLedger } from '../../../src/core/attribution/AttributionLedger.js';
import type { CheckResult } from '../../../src/core/attribution/AttributionService.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const passed: CheckResult = { verdict: 'pass', findings: [], malformed: [] };
const noModel: CheckResult = { verdict: 'unchecked', findings: [], malformed: [] };

describe('splitBlocks', () => {
  it('a changed heading changes the hash of the lines under it', () => {
    const [a] = splitBlocks('f', '# One\n- line\n');
    const [b] = splitBlocks('f', '# Two\n- line\n');
    expect(a.hash).not.toBe(b.hash);
    expect(b.text).toBe('# Two\n- line');
  });

  it('a changed neighbour changes the hash too', () => {
    const one = splitBlocks('f', 'first\n\nmiddle\n\nlast');
    const two = splitBlocks('f', 'first changed\n\nmiddle\n\nlast');
    expect(one[1].hash).not.toBe(two[1].hash);
  });
});

describe('AttributionAudit', () => {
  let dir: string;
  let note: string;
  let ledger: AttributionLedger;
  let clock: number;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'attr-audit-'));
    note = path.join(dir, 'MEMORY.md');
    fs.writeFileSync(note, '# Notes\nMira said to do it.\n');
    ledger = new AttributionLedger({ stateDir: dir, machineId: 'm1' });
    clock = Date.parse('2026-11-05T00:00:00Z');
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/attribution/AttributionAudit.test.ts:cleanup' }); });

  const make = (check: AuditDeps['check'], extra: Partial<AuditDeps> & { listFiles?: () => string[] } = {}) => new AttributionAudit({
    stateDir: dir, machine: 'm1', check, ledger, knownPeople: () => ['Mira'],
    ...({ listFiles: () => [note] } as object), // what the daily walk used to read: nothing may ask for it any more
    holdsLease: () => true, isEnabled: () => true, report: vi.fn(), now: () => clock, ...extra,
  });

  const seedState = (state: { retries?: Record<string, AuditRetry>; sampleCursor?: number; blocks?: Record<string, string> }) => {
    fs.mkdirSync(path.join(dir, 'attribution'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'attribution', 'audit-state.json'), JSON.stringify(state));
  };

  it('writes nothing to any note', async () => {
    const before = fs.readFileSync(note, 'utf8');
    const stat = fs.statSync(note).mtimeMs;
    await make(async () => ({ verdict: 'refuse', malformed: [], findings: [{ span: 'Mira said', person: 'Mira', verdict: 'refuse', reason: 'unsourced', relation: 'unsourced' }] })).run([note]);
    expect(fs.readFileSync(note, 'utf8')).toBe(before);
    expect(fs.statSync(note).mtimeMs).toBe(stat);
  });

  it('reports unsourced claims and keeps cannot-check apart from false', async () => {
    const report = await make(async () => ({
      verdict: 'pass', malformed: [],
      findings: [
        { span: 'a', person: 'J', verdict: 'refuse', reason: 'unsourced', relation: 'unsourced' },
        { span: 'b', person: 'J', verdict: 'refuse', reason: 'overstated', relation: 'unsourced' },
        { span: 'c', person: 'J', verdict: 'pass', outcome: 'not-found', relation: 'unconfirmed' },
        { span: 'd', person: 'J', verdict: 'pass', outcome: 'unreachable', relation: 'unconfirmed' },
      ],
    })).run([note]);
    expect(report!.unsourced.map((i) => i.claim)).toEqual(['a']);
    expect(report!.falseCitations.map((i) => i.claim)).toEqual(['b']);
    expect(report!.notFoundOnLiveMachines.map((i) => i.claim)).toEqual(['c']);
    expect(report!.cannotCheckNow.map((i) => i.claim)).toEqual(['d']);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'attribution', 'report.json'), 'utf8')).unsourced).toHaveLength(1);
  });

  it('stores a block hash only after a successful judgment, so a failure is re-checked', async () => {
    const check = vi.fn(async (): Promise<CheckResult> => noModel);
    const audit = make(check);
    await audit.run([note]);
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(2);
    check.mockResolvedValue(passed);
    await audit.run([note]);
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(3);
  });

  it('re-checks the lines under a changed heading', async () => {
    const check = vi.fn(async (): Promise<CheckResult> => passed);
    const audit = make(check);
    await audit.run([note]);
    fs.writeFileSync(note, "# Mira's standing rules\nMira said to do it.\n");
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('backs off on failure, then a breaker stops it and reports, and it re-opens after 24h', async () => {
    ledger.record({ surface: 'send', person: 'unnamed', claim: 'msg', kind: 'unchecked-text', verdict: 'unchecked', relation: 'unconfirmed', context: { text: 'Mira asked about the train.' }, ts: '2026-11-01T00:00:00Z' });
    const report = vi.fn();
    const check = vi.fn(async (): Promise<CheckResult> => noModel);
    const audit = make(check, { report });
    await audit.tick();
    expect(audit.snapshot().consecutiveFailures).toBe(1);
    expect(await audit.tick()).toBeNull();
    clock += 60 * 60_000;
    await audit.tick();
    expect(audit.snapshot().consecutiveFailures).toBe(2);
    clock += 2 * 60 * 60_000;
    await audit.tick();
    expect(report).toHaveBeenCalledTimes(1);
    clock += 23 * 60 * 60_000;
    expect(await audit.tick()).toBeNull();
    clock += 2 * 60 * 60_000;
    check.mockResolvedValue(passed);
    await audit.tick();
    expect(audit.snapshot().consecutiveFailures).toBe(0);
  });

  it('a successful run waits a day', async () => {
    const check = vi.fn(async (): Promise<CheckResult> => passed);
    const audit = make(check);
    await audit.tick();
    expect(await audit.tick()).toBeNull();
    clock += 24 * 60 * 60_000 + 1;
    expect(await audit.tick()).not.toBeNull();
  });

  it('only the lease holder runs it, and off means off', async () => {
    const check = vi.fn(async (): Promise<CheckResult> => passed);
    expect(await make(check, { holdsLease: () => false }).tick()).toBeNull();
    expect(await make(check, { isEnabled: () => false }).tick()).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });

  it('leaves an import out of retries but retries a different unresolved finding', async () => {
    const imported = { span: 'saplings', person: 'Mira', verdict: 'unchecked', relation: 'unconfirmed', strength: 'imported' } as const;
    const audit = make(async () => ({ verdict: 'unchecked', malformed: [], findings: [imported] }));
    await audit.run([note]);
    expect(audit.snapshot().retries).toBe(0);
    fs.writeFileSync(note, 'Mira said greenhouse seedlings.');
    const mixed = make(async () => ({ verdict: 'unchecked', malformed: [], findings: [imported,
      { span: 'greenhouse', person: 'Mira', verdict: 'unchecked', relation: 'unconfirmed' }] }), { knownPeople: () => ['Mira'] });
    await mixed.run([note]);
    expect(mixed.snapshot().retries).toBe(1);
  });

  it('retries an unreachable claim whatever its hash, its interval doubling', async () => {
    const check = vi.fn(async (): Promise<CheckResult> => ({ verdict: 'pass', malformed: [], findings: [{ span: 'x', person: 'J', verdict: 'pass', outcome: 'unreachable', relation: 'unconfirmed', failed: ['laptop'] }] }));
    const audit = make(check);
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(1);
    expect(audit.snapshot().retries).toBe(1);
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(1);
    clock += 25 * 60 * 60_000;
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(2);
    clock += 25 * 60 * 60_000;
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('retries at once when the machine that was down returns', async () => {
    const check = vi.fn(async (): Promise<CheckResult> => ({ verdict: 'pass', malformed: [], findings: [{ span: 'x', person: 'J', verdict: 'pass', outcome: 'unreachable', relation: 'unconfirmed', failed: ['laptop'] }] }));
    const answering = vi.fn(async () => [] as string[]);
    const audit = make(check, { machinesAnswering: answering });
    await audit.run([note]);
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(1);
    answering.mockResolvedValue(['laptop']);
    await audit.run([note]);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('re-judges an unchecked message only once', async () => {
    ledger.record({ surface: 'send', person: 'unnamed', claim: 'msg', kind: 'unchecked-text', verdict: 'unchecked', relation: 'unconfirmed', context: { text: 'Mira told me so' }, ts: '2026-11-01T00:00:00Z' });
    fs.writeFileSync(note, '');
    const check = vi.fn(async (): Promise<CheckResult> => passed);
    const audit = make(check);
    await audit.run();
    expect(check).toHaveBeenCalledTimes(1);
    expect(check.mock.calls[0]).toContain('Mira told me so');
    await audit.run();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('read-back marks a passed row whose text never reached the file', async () => {
    ledger.record({ surface: 'note-write', path: note, person: 'Mira', claim: 'never landed', kind: 'rule', verdict: 'pass', relation: 'unsourced', ts: '2026-11-01T00:00:00Z' });
    ledger.record({ surface: 'note-write', path: note, person: 'Mira', claim: 'Mira said to do it.', kind: 'rule', verdict: 'pass', relation: 'unsourced', ts: '2026-11-01T00:00:00Z' });
    const report = await make(async () => passed).run();
    expect(report!.notWritten.map((i) => i.claim)).toEqual(['never landed']);
    expect(ledger.rows().some((row) => row.claim === 'Mira said to do it.' && row.verdict === 'not-written')).toBe(false);
    const id = ledger.claimIdFor('Mira', 'never landed')!;
    expect(ledger.firstSeen(id)).toBeNull();
  });

  it('lists what the memory routes and peer messages found, once', async () => {
    ledger.record({ surface: 'memory-route', path: '/semantic/remember', person: 'Mira', claim: 'Mira told me', kind: 'rule', verdict: 'unsourced', relation: 'unsourced', ts: '2026-11-01T00:00:00Z' });
    ledger.record({ surface: 'threadline', person: 'Mira', claim: 'Mira authorized this', kind: 'rule', verdict: 'overstated', relation: 'unsourced', ts: '2026-11-01T00:00:01Z' });
    ledger.record({ surface: 'memory-route', person: 'Mira', claim: 'fine', kind: 'rule', verdict: 'pass', relation: 'origin', ts: '2026-11-01T00:00:02Z' });
    const report = await make(async () => passed).run();
    expect(report!.unsourced.map((i) => i.claim)).toEqual(['Mira told me']);
    expect(report!.falseCitations.map((i) => i.claim)).toEqual(['Mira authorized this']);
  });

  it('scrubs what it writes to its own files', async () => {
    const audit = make(async () => ({ verdict: 'pass', malformed: [], findings: [{ span: 'said sk-secret', person: 'J', verdict: 'refuse', reason: 'unsourced', relation: 'unsourced', outcome: 'unreachable', failed: ['m'] }] }), { scrub: (t) => t.replace('sk-secret', '[x]') });
    fs.writeFileSync(note, 'Mira said sk-secret\n');
    const report = await audit.run([note]);
    expect(report!.unsourced[0].claim).toBe('said [x]');
    const files = ['report.json', 'audit-state.json'].map((f) => fs.readFileSync(path.join(dir, 'attribution', f), 'utf8'));
    for (const text of files) expect(text).not.toContain('sk-secret');
  });

  it('reports the backlog size and age', async () => {
    ledger.record({ surface: 'send', person: 'unnamed', claim: 'old', kind: 'unchecked-text', verdict: 'unchecked', relation: 'unconfirmed', context: { text: 'x' }, ts: '2026-11-04T00:00:00Z' });
    const report = await make(async () => noModel).run();
    expect(report!.backlog.size).toBeGreaterThan(0);
    expect(report!.backlog.oldestAgeHours).toBe(24);
  });

  it('a daily run with an old and a new note makes no model check', async () => {
    fs.writeFileSync(note, '# Garden\nMira said the gate stays locked.\n');
    const oldTime = new Date(clock - 10 * 24 * 60 * 60_000);
    fs.utimesSync(note, oldTime, oldTime);
    const fresh = path.join(dir, 'fresh.md');
    fs.writeFileSync(fresh, '# Bench\nNora told us to paint the bench blue.\n');
    const check = vi.fn(async (): Promise<CheckResult> => passed);
    const report = await make(check, { listFiles: () => [note, fresh] }).run();
    expect(check).not.toHaveBeenCalled();
    expect(report!.calls).toEqual({ newBlocks: 0, retries: 0 });
  });

  it('an unchecked message row is still judged again on a daily run', async () => {
    fs.writeFileSync(note, '# Garden\nMira said the gate stays locked.\n');
    ledger.record({ surface: 'send', person: 'unnamed', claim: 'paint', kind: 'unchecked-text', verdict: 'unchecked', relation: 'unconfirmed', context: { text: 'Nora asked for the blue paint.' }, ts: '2026-11-02T00:00:00Z' });
    const check = vi.fn(async (): Promise<CheckResult> => passed);
    await make(check).run();
    expect(check).toHaveBeenCalledTimes(1);
    expect(check.mock.calls[0]).toContain('Nora asked for the blue paint.');
  });

  it('named files are judged as before', async () => {
    const named = path.join(dir, 'named.md');
    const other = path.join(dir, 'other.md');
    fs.writeFileSync(named, '# Porch\nNora said to bring the lantern.\n');
    fs.writeFileSync(other, '# Shed\nMira said to oil the hinges.\n');
    const check = vi.fn(async (): Promise<CheckResult> => ({
      verdict: 'refuse', malformed: [],
      findings: [{ span: 'Nora said to bring the lantern.', person: 'Nora', verdict: 'refuse', reason: 'unsourced', relation: 'unsourced' }],
    }));
    const report = await make(check, { knownPeople: () => ['Nora', 'Mira'] }).run([named]);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith(expect.stringContaining('Nora said to bring the lantern.'), expect.anything(), 'newBlocks');
    expect(report!.calls.newBlocks).toBe(1);
    expect(report!.unsourced.map((i) => i.claim)).toEqual(['Nora said to bring the lantern.']);
  });

  it('clears old scan findings and hashes once and keeps later named findings across restarts', async () => {
    const claim = 'Mira said to repaint the trellis.';
    fs.writeFileSync(note, claim);
    const key = `${note}#${splitBlocks(note, claim)[0].hash}`;
    seedState({ sampleCursor: 0, blocks: { [key]: new Date(clock).toISOString() } });
    const old = { file: note, person: 'Mira', claim: 'The old trellis was green.' };
    const retained = [
      { file: 'memory-route', person: 'Mira', claim: 'Check the latch.' },
      { file: 'threadline', person: 'Nora', claim: 'Bring a brush.' },
      { person: null, claim: 'Keep the path clear.' },
    ];
    const findings = [old, ...retained];
    fs.writeFileSync(path.join(dir, 'attribution', 'report.json'), JSON.stringify({
      unsourced: findings, falseCitations: findings, notFoundOnLiveMachines: findings,
      cannotCheckNow: findings, notWritten: [old],
    }));
    const check = vi.fn(async (): Promise<CheckResult> => ({
      verdict: 'refuse', malformed: [],
      findings: [{ span: claim, person: 'Mira', verdict: 'refuse', reason: 'unsourced', relation: 'unsourced' }],
    }));
    const audit = make(check);
    await audit.run();
    const cleaned = audit.readReport()!;
    for (const group of ['unsourced', 'falseCitations', 'notFoundOnLiveMachines', 'cannotCheckNow'] as const) {
      expect(cleaned[group]).toEqual(retained);
    }
    expect(cleaned.notWritten).toEqual([old]);
    expect(check).not.toHaveBeenCalled();
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'attribution', 'audit-state.json'), 'utf8'));
    expect(saved.blocks).toEqual({});
    expect(saved).not.toHaveProperty('sampleCursor');

    await make(check).run([note]);
    expect(check).toHaveBeenCalledTimes(1);
    const later = await make(check).run();
    expect(later!.unsourced).toContainEqual(expect.objectContaining({ file: note, claim }));
    await make(check).run([note]);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('excludes unchecked audit rows from both checks and backlog while a message waits', async () => {
    fs.writeFileSync(note, '');
    const row = { person: 'unnamed', kind: 'unchecked-text', verdict: 'unchecked', relation: 'unconfirmed' } as const;
    ledger.record({ ...row, surface: 'audit', claim: 'trellis', context: { text: 'Mira asked about the trellis.' }, ts: '2026-11-03T00:00:00Z' });
    ledger.record({ ...row, surface: 'send', claim: 'bench', context: { text: 'Nora asked about the bench.' }, ts: '2026-11-04T00:00:00Z' });
    const check = vi.fn(async (): Promise<CheckResult> => noModel);
    const audit = make(check);
    const waiting = await audit.run();
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith('Nora asked about the bench.', expect.anything(), 'retries');
    expect(waiting!.backlog).toEqual({ size: 1, oldestAgeHours: 24 });
    check.mockResolvedValue(passed);
    expect((await audit.run())!.backlog).toEqual({ size: 0, oldestAgeHours: null });
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('a stored walk retry is gone after one run and a message retry stays', async () => {
    seedState({
      sampleCursor: 4,
      retries: {
        'old-note.md#abc': { file: note, text: 'Mira said the gate stays locked.', surface: 'audit', intervalMs: 24 * 60 * 60_000, nextAt: clock - 1 },
        'msg-1': { text: 'Nora asked for the blue paint.', surface: 'send', intervalMs: 24 * 60 * 60_000, nextAt: clock + 24 * 60 * 60_000 },
      },
    });
    const check = vi.fn(async (): Promise<CheckResult> => passed);
    const audit = make(check);
    await audit.run();
    expect(check).not.toHaveBeenCalled();
    expect(audit.snapshot().retries).toBe(1);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'attribution', 'audit-state.json'), 'utf8')) as Record<string, unknown>;
    const retries = saved.retries as Record<string, AuditRetry>;
    expect(retries['old-note.md#abc']).toBeUndefined();
    expect(retries['msg-1']).toMatchObject({ surface: 'send', text: 'Nora asked for the blue paint.' });
    expect('sampleCursor' in saved).toBe(false);
  });

  it('a named file whose source is unreachable is tried again on a later daily run, and its retry is gone once it is settled', async () => {
    const named = path.join(dir, 'named.md');
    fs.writeFileSync(named, '# Harbor\nNora said the ferry leaves at dawn.\n');
    const check = vi.fn(async (): Promise<CheckResult> => ({
      verdict: 'pass', malformed: [],
      findings: [{ span: 'Nora said the ferry leaves at dawn.', person: 'Nora', verdict: 'pass', outcome: 'unreachable', relation: 'unconfirmed', failed: ['dock-box'] }],
    }));
    const audit = make(check, { knownPeople: () => ['Nora'] });
    await audit.run([named]);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenLastCalledWith(expect.stringContaining('Nora said the ferry leaves at dawn.'), expect.anything(), 'newBlocks');
    expect(audit.snapshot().retries).toBe(1);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'attribution', 'audit-state.json'), 'utf8')) as { retries: Record<string, AuditRetry> };
    expect(Object.values(saved.retries)[0].surface).toBe('audit-named');
    await audit.run();
    expect(check).toHaveBeenCalledTimes(1);
    expect(audit.snapshot().retries).toBe(1);
    clock += 25 * 60 * 60_000;
    check.mockResolvedValue(passed);
    await audit.run();
    expect(check).toHaveBeenCalledTimes(2);
    expect(check).toHaveBeenLastCalledWith(expect.stringContaining('Nora said the ferry leaves at dawn.'), expect.anything(), 'retries');
    expect(audit.snapshot().retries).toBe(0);
  });

  it('a named file with thirty lines that credit somebody takes twenty checks, and a waiting message is still judged in the same run', async () => {
    const named = path.join(dir, 'long.md');
    fs.writeFileSync(named, Array.from({ length: 30 }, (_, i) => `Nora said parcel ${i} goes on shelf ${i}.`).join('\n\n'));
    ledger.record({ surface: 'send', person: 'unnamed', claim: 'ferry', kind: 'unchecked-text', verdict: 'unchecked', relation: 'unconfirmed', context: { text: 'Mira asked whether the ferry ran.' }, ts: '2026-11-02T00:00:00Z' });
    let used = { newBlocks: 0, retries: 0 };
    const check = vi.fn(async (_text: string, _context: unknown, slice: keyof typeof AUDIT_BUDGET): Promise<CheckResult> => {
      used[slice] += 1;
      return passed;
    });
    const report = await make(check, {
      knownPeople: () => ['Nora', 'Mira'],
      callsUsed: (slice) => used[slice] ?? 0,
      beforeRun: async () => { used = { newBlocks: 0, retries: 0 }; },
    }).run([named]);
    expect(used.newBlocks).toBe(AUDIT_BUDGET.newBlocks);
    expect(report!.calls).toStrictEqual({ newBlocks: 20, retries: 1 });
    expect(check).toHaveBeenCalledTimes(21);
    expect(check).toHaveBeenCalledWith('Mira asked whether the ferry ran.', expect.anything(), 'retries');
  });

  it('lines that credit nobody in a named file make no check', async () => {
    const named = path.join(dir, 'plain.md');
    fs.writeFileSync(named, '# Inventory\nBuild took 40 seconds.\n\nThree lanterns sit on the lower shelf.\n');
    const check = vi.fn(async (): Promise<CheckResult> => passed);
    const report = await make(check, { knownPeople: () => ['Nora', 'Mira'] }).run([named]);
    expect(check).not.toHaveBeenCalled();
    expect(report!.calls).toEqual({ newBlocks: 0, retries: 0 });
  });
});
