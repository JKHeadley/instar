import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CodexRolloutTailer } from '../../src/core/MomentumCodexTurnEnds.js';

const done = (id: string, msg = 'm') => JSON.stringify({ timestamp: '2026-11-29T03:00:00.000Z', type: 'event_msg', payload: { type: 'task_complete', turn_id: id, last_agent_message: msg } }) + '\n';

describe('CodexRolloutTailer', () => {
  it('starts at the end on first look, then returns each completed turn once after commit', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-codex-'));
    const f = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(f, done('old'));
    const t = new CodexRolloutTailer(path.join(dir, 'cursors'));
    const first = t.poll(f); expect(first.ends).toEqual([]); first.commit();
    fs.appendFileSync(f, JSON.stringify({ type: 'response_item', payload: { type: 'message' } }) + '\n' + done('t1', 'hi') + 'not json\n');
    const p = t.poll(f);
    expect(p.ends.map((e) => [e.turnId, e.lastMessage])).toEqual([['t1', 'hi']]);
    expect(t.poll(f).ends).toHaveLength(1); // not committed yet: returned again
    p.commit();
    expect(t.poll(f).ends).toEqual([]);
  });

  it('waits for a partial last line; a replaced file restarts at its end', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-codex-'));
    const f = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(f, '');
    const t = new CodexRolloutTailer(path.join(dir, 'cursors'));
    t.poll(f).commit();
    const line = done('t2');
    fs.appendFileSync(f, line.slice(0, 20));
    const a = t.poll(f); expect(a.ends).toEqual([]); a.commit();
    fs.appendFileSync(f, line.slice(20));
    expect(t.poll(f).ends.map((e) => e.turnId)).toEqual(['t2']);
    fs.writeFileSync(`${f}.new`, done('x') + done('y')); fs.renameSync(`${f}.new`, f); // a replaced file (new inode)
    expect(t.poll(f).ends).toEqual([]);
  });
  it('a missing file is nothing', () => {
    expect(new CodexRolloutTailer(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-codex-'))).poll('/nonexistent/x.jsonl').ends).toEqual([]);
  });

  it('a line longer than the read window never stops later turn ends from being read', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-codex-'));
    const f = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(f, '');
    const t = new CodexRolloutTailer(path.join(dir, 'cursors'));
    t.poll(f).commit();
    fs.appendFileSync(f, JSON.stringify({ type: 'response_item', payload: { type: 'message', text: 'x'.repeat(3 * 1024 * 1024) } }) + '\n' + done('after'));
    const seen: string[] = [];
    for (let i = 0; i < 4 && seen.length === 0; i++) { const p = t.poll(f); seen.push(...p.ends.map((e) => e.turnId)); p.commit(); }
    expect(seen).toEqual(['after']);
  });
});

