/**
 * Unit tests for codexTurnState — the Codex turn leg of the busy-turn gate
 * (docs/specs/account-move-continuity-repair.md §5, "Codex turn signal").
 * Real temp JSONL rollouts; no mocks of fs.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  readCodexTurnState,
  forgetCodexTurnState,
  codexTurnStateReadStats,
  resetCodexTurnStateForTests,
  CODEX_TURN_STATE_MAX_ENTRIES,
} from '../../src/core/codexTurnState.js';

const line = (o: unknown): string => JSON.stringify(o) + '\n';
const meta = () => line({ type: 'session_meta', payload: { id: 'thread-1' } });
const started = (turnId?: string) =>
  line({ type: 'event_msg', payload: { type: 'task_started', ...(turnId ? { turn_id: turnId } : {}) } });
const complete = (turnId?: string) =>
  line({ type: 'event_msg', payload: { type: 'task_complete', ...(turnId ? { turn_id: turnId } : {}) } });
const aborted = (turnId?: string) =>
  line({ type: 'event_msg', payload: { type: 'turn_aborted', ...(turnId ? { turn_id: turnId } : {}) } });
const call = (callId: string, kind: 'function_call' | 'custom_tool_call' = 'function_call') =>
  line({ type: 'response_item', payload: { type: kind, call_id: callId, name: 'shell', arguments: '{}' } });
const output = (callId: string, text = 'ok', kind: 'function_call_output' | 'custom_tool_call_output' = 'function_call_output') =>
  line({ type: 'response_item', payload: { type: kind, call_id: callId, output: text } });
const assistant = (text: string) =>
  line({ type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] } });

let dir: string;
let file: string;

beforeEach(() => {
  resetCodexTurnStateForTests();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-turn-state-'));
  file = path.join(dir, 'rollout.jsonl');
});

afterEach(() => {
  resetCodexTurnStateForTests();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/codexTurnState.test.ts:cleanup' });
});

describe('readCodexTurnState — verdict rules', () => {
  it('an open task reads working', async () => {
    fs.writeFileSync(file, meta() + started('t1') + assistant('thinking'));
    expect(await readCodexTurnState(file)).toBe('working');
  });

  it('an open tool call inside the open turn reads working', async () => {
    fs.writeFileSync(file, meta() + started('t1') + call('c1') + output('c1') + call('c2', 'custom_tool_call'));
    expect(await readCodexTurnState(file)).toBe('working');
  });

  it('a completed turn reads idle', async () => {
    fs.writeFileSync(file, meta() + started('t1') + call('c1') + output('c1') + assistant('done') + complete('t1'));
    expect(await readCodexTurnState(file)).toBe('idle');
  });

  it('an aborted turn with an unmatched call reads idle (unmatched calls in a closed turn are ignored)', async () => {
    fs.writeFileSync(file, meta() + started('t1') + call('c1') + aborted('t1'));
    expect(await readCodexTurnState(file)).toBe('idle');
  });

  it('only the most recent turn counts: a closed old turn then an open new one reads working', async () => {
    fs.writeFileSync(file, meta() + started('t0') + complete('t0') + started('t1'));
    expect(await readCodexTurnState(file)).toBe('working');
  });

  it('no task_started anywhere reads indeterminate', async () => {
    fs.writeFileSync(file, meta() + assistant('hello') + complete('t1'));
    expect(await readCodexTurnState(file)).toBe('indeterminate');
  });

  it('an empty file reads indeterminate', async () => {
    fs.writeFileSync(file, '');
    expect(await readCodexTurnState(file)).toBe('indeterminate');
  });

  it('a missing file reads indeterminate', async () => {
    expect(await readCodexTurnState(path.join(dir, 'nope.jsonl'))).toBe('indeterminate');
  });

  it('an unparseable complete line in the current turn reads indeterminate', async () => {
    fs.writeFileSync(file, meta() + started('t1') + '{not json at all\n');
    expect(await readCodexTurnState(file)).toBe('indeterminate');
  });

  it('a mismatched turn_id on the end event does not close the turn (working)', async () => {
    fs.writeFileSync(file, meta() + started('t1') + complete('t2'));
    expect(await readCodexTurnState(file)).toBe('working');
  });

  it('when only one event carries a turn_id, file order decides (idle)', async () => {
    fs.writeFileSync(file, meta() + started('t1') + complete());
    expect(await readCodexTurnState(file)).toBe('idle');
    resetCodexTurnStateForTests();
    fs.writeFileSync(file, meta() + started() + aborted('t9'));
    expect(await readCodexTurnState(file)).toBe('idle');
  });

  it('a matching end after a mismatched one closes the turn', async () => {
    fs.writeFileSync(file, meta() + started('t1') + complete('t2') + complete('t1'));
    expect(await readCodexTurnState(file)).toBe('idle');
  });
});

describe('readCodexTurnState — incremental cache', () => {
  it('an unchanged file is not re-read', async () => {
    fs.writeFileSync(file, meta() + started('t1'));
    expect(await readCodexTurnState(file)).toBe('working');
    const before = codexTurnStateReadStats();
    expect(await readCodexTurnState(file)).toBe('working');
    const after = codexTurnStateReadStats();
    expect(after.reads).toBe(before.reads);
    expect(after.bytesRead).toBe(before.bytesRead);
  });

  it('an appended file is read only from the kept offset', async () => {
    const head = meta() + started('t1') + call('c1');
    fs.writeFileSync(file, head);
    expect(await readCodexTurnState(file)).toBe('working');
    const before = codexTurnStateReadStats().bytesRead;
    const tail = output('c1') + complete('t1');
    fs.appendFileSync(file, tail);
    expect(await readCodexTurnState(file)).toBe('idle');
    expect(codexTurnStateReadStats().bytesRead - before).toBe(Buffer.byteLength(tail));
  });

  it('an appended new turn reopens the state', async () => {
    fs.writeFileSync(file, meta() + started('t1') + complete('t1'));
    expect(await readCodexTurnState(file)).toBe('idle');
    fs.appendFileSync(file, started('t2'));
    expect(await readCodexTurnState(file)).toBe('working');
  });

  it('a replaced file (new inode) is read afresh', async () => {
    fs.writeFileSync(file, meta() + started('t1'));
    expect(await readCodexTurnState(file)).toBe('working');
    const replacement = path.join(dir, 'replacement.jsonl');
    // Same leading bytes, then a close: an append-only reader from the old
    // offset would also get this right, so make it longer AND different up front.
    fs.writeFileSync(replacement, started('zz') + complete('zz') + meta());
    const oldIno = fs.statSync(file).ino;
    fs.renameSync(replacement, file);
    expect(fs.statSync(file).ino).not.toBe(oldIno);
    const before = codexTurnStateReadStats().bytesRead;
    expect(await readCodexTurnState(file)).toBe('idle');
    expect(codexTurnStateReadStats().bytesRead - before).toBe(fs.statSync(file).size);
  });

  it('a file that shrank is read afresh', async () => {
    fs.writeFileSync(file, meta() + started('t1') + complete('t1') + started('t2'));
    expect(await readCodexTurnState(file)).toBe('working');
    fs.truncateSync(file, Buffer.byteLength(meta() + started('t1') + complete('t1')));
    expect(await readCodexTurnState(file)).toBe('idle');
  });

  it('a partial final line is not consumed until it is complete', async () => {
    const endLine = complete('t1');
    const cut = 20;
    fs.writeFileSync(file, meta() + started('t1') + endLine.slice(0, cut));
    // The partial task_complete is not consumed: the turn is still open.
    expect(await readCodexTurnState(file)).toBe('working');
    const before = codexTurnStateReadStats().bytesRead;
    fs.appendFileSync(file, endLine.slice(cut));
    expect(await readCodexTurnState(file)).toBe('idle');
    // The re-read started at the beginning of the partial line, not after it.
    expect(codexTurnStateReadStats().bytesRead - before).toBe(Buffer.byteLength(endLine));
  });

  it('forgetCodexTurnState drops the entry so the next probe reads afresh', async () => {
    fs.writeFileSync(file, meta() + started('t1'));
    await readCodexTurnState(file);
    expect(codexTurnStateReadStats().cachedEntries).toBe(1);
    forgetCodexTurnState(file);
    expect(codexTurnStateReadStats().cachedEntries).toBe(0);
    const before = codexTurnStateReadStats().reads;
    expect(await readCodexTurnState(file)).toBe('working');
    expect(codexTurnStateReadStats().reads).toBeGreaterThan(before);
  });

  it('the cache is LRU-bounded', async () => {
    for (let i = 0; i < CODEX_TURN_STATE_MAX_ENTRIES + 5; i += 1) {
      const f = path.join(dir, `r${i}.jsonl`);
      fs.writeFileSync(f, started(`t${i}`));
      await readCodexTurnState(f);
    }
    expect(codexTurnStateReadStats().cachedEntries).toBe(CODEX_TURN_STATE_MAX_ENTRIES);
  });
});

describe('readCodexTurnState — no size cap', () => {
  it('reads a >1MB tool output in the open turn back to its task_started', async () => {
    const big = 'x'.repeat(2_500_000) + ' mentions task_started inside the output text';
    fs.writeFileSync(
      file,
      meta() + started('t0') + complete('t0') + started('t1') + call('c1') + output('c1', big) + call('c2') + output('c2', big),
    );
    expect(fs.statSync(file).size).toBeGreaterThan(5_000_000);
    // A capped reader would miss the t1 start and fall back to t0's state or no start.
    expect(await readCodexTurnState(file)).toBe('working');
  });

  it('a huge closed turn reads idle', async () => {
    const big = 'y'.repeat(3_000_000);
    fs.writeFileSync(file, meta() + started('t1') + call('c1') + output('c1', big) + complete('t1'));
    expect(await readCodexTurnState(file)).toBe('idle');
  });
});
