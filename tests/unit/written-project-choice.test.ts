import { describe, expect, it, vi } from 'vitest';
import type { ChoiceSources } from '../../src/core/WrittenProjectChoice.js';

import path from 'node:path';

async function writtenProjectChoice(...args: Parameters<typeof import('../../src/core/WrittenProjectChoice.js').writtenProjectChoice>) {
  const reader = await import(path.resolve(__dirname, '../../src/core/WrittenProjectChoice.ts'));
  return reader.writtenProjectChoice(...args);
}

const line = '[Garden](https://t.me/c/222/77)';
const mark = (n: number) => '[source: telegram 11/' + n + ' 2026-01-02]';
const lead = { list: mark(1), selection: mark(2), answer: mark(3), linkedLine: line, correction: mark(4), goal: mark(5), proposedChecks: ['The fence stands.'] };
const at = (n: number) => new Date(Date.UTC(2026, 0, 2, 10, n)).toISOString();
function fixture() {
  const text = ['', '1. Garden\n2. Shed\n3. Boat', '1, 2', 'Your two picks\n' + line + '\n[Shed](https://t.me/c/222/88)\n\nOther work\n[Boat](https://t.me/c/222/99)', 'Drop the shed, keep the garden.', 'I want a fence.'];
  const edits: Record<number, Record<string, unknown>> = {};
  const sources: ChoiceSources = {
    group: '222', identity: () => 'Owner', ownerUid: () => 7,
    resolve: async ref => {
      const n = Number(ref.message);
      const fromUser = n !== 1 && n !== 3 && n !== 6;
      return { outcome: 'found', failed: [], authorship: fromUser ? 'human' : 'agent-outbound',
        row: { topicId: Number(ref.conversation), messageId: n, timestamp: at(n), text: text[n], fromUser,
          forwarded: false, provenance: fromUser ? 'user' : 'agent', telegramUserId: 7, ...edits[n] } };
    },
    since: async () => [2, 4, 5].map(n => ({ id: 'telegram:11/' + n, at: at(n), conversation: 'telegram 11', text: text[n], before: null })),
    understands: async e => e.key === 'telegram:77' && !e.later.some(w => w.text === 'Stop the garden.'),
  };
  return { edits, sources, text, read: (l = lead, key = 'telegram:77') => writtenProjectChoice(key, l, sources) };
}

describe('written project choice', () => {
  it('separates the owner’s selection and goal from the proposed mapping and checks', async () => {
    const f = fixture();
    expect(await f.read()).toEqual({ chosenAt: at(2), choice: '1, 2', correction: f.text[4], goal: 'I want a fence.', mappedTo: 'Garden', proposedChecks: lead.proposedChecks });
    expect(await f.read({ ...lead, linkedLine: '[Shed](https://t.me/c/222/88)' }, 'telegram:88')).toBeNull();
  });
  it('takes a choice typed in the app between two Telegram messages of the agent, and none that came after the answer', async () => {
    const app = 4_600_000_000_000_000; // the app gives far higher numbers than Telegram
    const f = fixture();
    const { resolve, since } = f.sources;
    f.sources.resolve = async ref => {
      if (Number(ref.message) !== app) return resolve(ref);
      const found = await resolve({ ...ref, message: '2' });
      return { ...found, row: { ...found.row!, messageId: app } };
    };
    f.sources.since = async (...args: Parameters<typeof since>) => (await since(...args)).map(m => m.id === 'telegram:11/2' ? { ...m, id: 'telegram:11/' + app } : m);
    const typed = { ...lead, selection: mark(app) };
    expect(await f.read(typed)).toMatchObject({ choice: '1, 2', mappedTo: 'Garden' });
    f.edits[2] = { timestamp: at(9) };
    expect(await f.read(typed)).toBeNull();
  });
  it('shows only verified goals and keeps a choice when the goal is unavailable', async () => {
    const f = fixture();
    f.edits[5] = { telegramUserId: 9 };
    const result = await f.read();
    expect(result?.choice).toBe('1, 2');
    expect(result).not.toHaveProperty('goal');
    expect(await f.read({ ...lead, goal: mark(8) })).toEqual(result);
  });
  it('replaces the corrected pick only through its later linked reply', async () => {
    const f = fixture();
    f.text[4] = 'Keep the garden. Replace the shed with the boat.';
    f.text[6] = 'I replaced it with [Boat](https://t.me/c/222/99).';
    f.sources.understands = async e => e.key === 'telegram:77' || (e.key === 'telegram:99' && !!e.correctionAnswer);
    const shed = { ...lead, linkedLine: '[Shed](https://t.me/c/222/88)' };
    const boat = { ...shed, correctionAnswer: mark(6), replacementLine: f.text[6] };
    expect(await f.read(shed, 'telegram:88')).toBeNull();
    expect(await f.read()).toMatchObject({ mappedTo: 'Garden', correction: f.text[4] });
    expect(await f.read(boat, 'telegram:99')).toMatchObject({ mappedTo: 'Boat', correction: f.text[4], chosenAt: at(4) });
    expect(await f.read({ ...boat, correctionAnswer: mark(3) }, 'telegram:99')).toBeNull();
    expect(await f.read({ ...boat, replacementLine: 'Other' }, 'telegram:99')).toBeNull();
    expect(await f.read(boat, 'telegram:88')).toBeNull();
  });
  it('rejects a stranger, a forwarded choice, a quotation and a correction from somebody else', async () => {
    for (const [n, change] of [[2, { telegramUserId: 9 }], [2, { forwarded: true }], [4, { telegramUserId: 9 }], [4, { text: '> copied' }]] as const) {
      const f = fixture();
      f.edits[n] = change;
      expect(await f.read()).toBeNull();
    }
  });
  it('requires the same conversation and exact line inside the selected section', async () => {
    const f = fixture();
    f.sources.understands = async () => true;
    expect(await f.read({ ...lead, list: '' })).toBeNull();
    expect(await f.read({ ...lead, list: mark(1).replace('11/', '12/') })).toBeNull();
    expect(await f.read({ ...lead, linkedLine: line + ' extra' })).toBeNull();
    expect(await f.read({ ...lead, linkedLine: '[Boat](https://t.me/c/222/99)' }, 'telegram:99')).toBeNull();
  });
  it('refuses missing coverage and a later withdrawal even in another conversation', async () => {
    const f = fixture();
    const words = await f.sources.since(at(2));
    f.sources.since = async () => words;
    f.sources.understands = async () => {
      words!.push({ id: 'telegram:44/7', at: at(7), conversation: 'telegram 44', before: null, text: 'I changed my mind.' });
      return true;
    };
    expect(await f.read()).toBeNull();
    f.sources.understands = fixture().sources.understands;
    f.sources.since = async () => null;
    expect(await f.read()).toBeNull();
    f.sources.since = async () => [...words!, { id: 'telegram:44/6', at: at(6), conversation: 'telegram 44', text: 'Stop the garden.', before: null }];
    expect(await f.read()).toBeNull();
  });
});

async function withJudge(run: (judge: any, evidence: any, calls: string[]) => Promise<void>) {
  const { choiceJudge } = await import('../../src/server/writtenChoiceReader.js');
  const { mkdtempSync, mkdirSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { SafeFsExecutor } = await import('../../src/core/SafeFsExecutor.js');
  const dir = mkdtempSync(path.join(tmpdir(), 'project-choice-'));
  try {
    mkdirSync(path.join(dir, 'state'));
    const calls: string[] = [];
    const make = (evaluate = async (prompt: string) => { calls.push(prompt); return 'YES'; }) =>
      choiceJudge({ config: { stateDir: dir }, intelligence: { evaluate } } as any);
    await run(make, { key: 'telegram:77', selection: { ref: { channel: 'telegram', conversation: '11', message: '42', date: '2026-01-01' }, text: 'Work on the canoe.' }, later: [] }, calls);
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'remove choice fixture' });
  }
}

it('keeps the initial choice and bounded withdrawal decisions across restart and only reads new messages', () =>
  withJudge(async (make, e, calls) => {
    e.later = [1, 2, 3].map(id => ({ id, text: 'x'.repeat(105000) }));
    expect(await make()(e)).toBe(true);
    expect(calls).toHaveLength(4);
    expect(calls.every(p => p.length < 200000)).toBe(true);
    expect(await make()(e, true)).toBe(true);
    e.later.push({ id: 4, text: 'Another canoe.' });
    expect(await make()(e, true)).toBe(true);
    expect(calls).toHaveLength(4);
    expect(await make()(e)).toBe(true);
    expect(calls).toHaveLength(5);
    expect(calls[4]).not.toContain('xxxxx');
  }));

it('bounds a stalled model reading and omits a pending choice immediately on the page', () =>
  withJudge(async (make, e) => {
    vi.useFakeTimers();
    try {
      const evaluate = vi.fn(() => new Promise(() => {}));
      const judge = make(evaluate);
      const pending = expect(judge(e)).rejects.toThrow('written-choice-timeout');
      expect(await judge(e, true)).toBe(false);
      expect(evaluate).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(25001);
      await pending;
    } finally { vi.useRealTimers(); }
  }));

it('keeps a withdrawal when an optional goal disappears or changes', () =>
  withJudge(async (make, e) => {
    const judge = make(async (prompt: string) => prompt.includes('Cancel it.') ? 'NO' : 'YES');
    e.goal = { text: 'Repair the canoe.' };
    e.later.push({ id: 1, text: 'Cancel it.' });
    await expect(judge(e)).rejects.toThrow('written-choice-withdrawn');
    const reread = vi.fn(async () => 'YES');
    delete e.goal;
    await expect(make(reread)(e)).rejects.toThrow('written-choice-withdrawn');
    e.goal = { text: 'Dry the canoe.' };
    await expect(make(reread)(e)).rejects.toThrow('written-choice-withdrawn');
    expect(reread).not.toHaveBeenCalled();
    e.goal = { text: 'Repair the canoe.' };
    await expect(make(reread)(e, false, 2)).rejects.toThrow('written-choice-withdrawn');
    expect(reread).not.toHaveBeenCalled();
    e.selection.ref.message = '55';
    expect(await make(reread)(e)).toBe(true);
  }));

it('rechecks a refusal independently and records two refusals with a review key', () =>
  withJudge(async (make, e) => {
    const read = vi.fn(async () => 'NO').mockResolvedValueOnce('NO').mockResolvedValueOnce('YES');
    expect(await make(read)(e)).toBe(true);
    await expect(make(read)(e, false, 2)).rejects.toMatchObject({ message: 'written-choice-not-verified', review: expect.any(String) });
    expect(read).toHaveBeenCalledTimes(4);
    expect(await make()(e, false, 3)).toBe(true);
  }));
