import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MomentumTurnEndQueue } from '../../src/core/MomentumTurnEndQueue.js';

const ev = (n: number) => ({ conversationKey: 'telegram:1', tmuxSession: 's', framework: 'claude-code', at: n, lastMessage: `m${n}`, claudeSessionId: null });

describe('MomentumTurnEndQueue', () => {
  it('appends events and consumes each once, in order', async () => {
    const q = new MomentumTurnEndQueue(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-q-')));
    q.append(ev(1)); q.append(ev(2));
    const seen: number[] = [];
    expect(await q.consume(async (e) => { seen.push(e.at); return true; })).toBe(2);
    expect(seen).toEqual([1, 2]);
    expect(await q.consume(async () => true)).toBe(0);
  });

  it('an event not durably handled is processed again (the cursor waits)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-q-'));
    const q = new MomentumTurnEndQueue(dir);
    q.append(ev(1)); q.append(ev(2));
    let first = true;
    expect(await q.consume(async (e) => { if (e.at === 2 && first) { first = false; return false; } return true; })).toBe(1);
    // A fresh queue on the same directory (a restart) resumes at event 2.
    const seen: number[] = [];
    expect(await new MomentumTurnEndQueue(dir).consume(async (e) => { seen.push(e.at); return true; })).toBe(1);
    expect(seen).toEqual([2]);
  });

  it('a throwing handler is treated as not handled', async () => {
    const q = new MomentumTurnEndQueue(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-q-')));
    q.append(ev(1));
    expect(await q.consume(async () => { throw new Error('x'); })).toBe(0);
    expect(await q.consume(async () => true)).toBe(1);
  });

  it('skips a corrupt line without stalling the queue', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-q-'));
    const q = new MomentumTurnEndQueue(dir);
    fs.appendFileSync(path.join(dir, 'turn-ends.jsonl'), 'not json\n');
    q.append(ev(3));
    const seen: number[] = [];
    await q.consume(async (e) => { seen.push(e.at); return true; });
    expect(seen).toEqual([3]);
  });

  it('caps a huge last message and never throws from append', () => {
    const q = new MomentumTurnEndQueue(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-q-')));
    expect(typeof q.append({ ...ev(1), lastMessage: 'x'.repeat(100_000) })).toBe('string');
  });
});
