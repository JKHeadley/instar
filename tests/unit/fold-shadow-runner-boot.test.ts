/**
 * Unit — the shadow runner's trigger wiring (context-budget-layered-summaries
 * §16 Phase 2; slice P2-4b). A topic session's `Stop` event triggers one run;
 * the handoff turn's own `Stop` is routed to the waiting runner (never a second
 * fold); one fold per machine at a time; switch off ⇒ nothing; a non-topic or
 * non-Claude session ⇒ nothing.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const runs: Array<{ topicKey: string }> = [];
let release: (() => void) | null = null;
let awaitedReply: string | null | undefined;
let onArmed: (() => void) | null = null;
let expectedParent: string | undefined;
let gen = 0; // each test's runner writes only its own result (a late reply from a previous test is ignored)

vi.mock('../../src/monitoring/foldShadowRunner.js', () => ({
  runShadowFoldOnStop: async (deps: { session: { awaitTurnEnd: (s: unknown, ms: number, tick: () => void) => Promise<string | null>; armTurnWait?: (s: unknown, ms: number, tick: () => void, request: string, parent?: string) => Promise<{ reply: Promise<string | null> }> } }, s: { topicKey: string }) => {
    const my = gen;
    runs.push({ topicKey: s.topicKey });
    // Mirrors the real runner: arm (boundary captured), then "inject", then await the reply.
    let armed: { reply: Promise<string | null> } | null = null;
    if (deps.session.armTurnWait) {
      try { armed = await deps.session.armTurnWait(s, 60_000, () => undefined, '[internal: context-budget handoff request, fold fold-T, request fold-T-r0; not from the operator]', expectedParent); }
      catch { if (my === gen) awaitedReply = 'ABORTED'; await new Promise<void>((r) => { release = r; }); return null; }
    }
    onArmed?.();
    const reply = armed ? await armed.reply : await deps.session.awaitTurnEnd(s, 60_000, () => undefined);
    if (my === gen) awaitedReply = reply;
    await new Promise<void>((r) => { release = r; });
    return null;
  },
}));

import { startShadowFoldRunner, type ShadowRunnerBootDeps } from '../../src/monitoring/foldShadowRunnerBoot.js';

function harness(o: { enabled?: boolean } = {}) {
  let cb: ((p: Record<string, unknown>) => void) | null = null;
  const sessions = [
    { id: 'live-a', tmuxSession: 'echo-1', telegramTopicId: 1, claudeSessionId: 'c-a', framework: 'claude-code' },
    { id: 'live-b', tmuxSession: 'echo-2', telegramTopicId: 2, claudeSessionId: 'c-b', framework: 'claude-code' },
    { id: 'codex-c', tmuxSession: 'echo-3', telegramTopicId: 3, claudeSessionId: 'c-c', framework: 'codex-cli' },
    { id: 'job-d', tmuxSession: 'job-4', claudeSessionId: 'c-d', framework: 'claude-code' },
  ];
  // Each session's transcript: a reply is written there (after the request carrying the fold id) before its Stop.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fold-boot-h-'));
  const tpath = (id: string) => path.join(dir, `${id}.jsonl`);
  for (const s of sessions) fs.writeFileSync(tpath(s.id), '');
  const d = {
    stateDir: '/tmp/none', enabled: () => o.enabled ?? true, sessions: () => sessions, transcriptPath: (s: { id: string }) => tpath(s.id),
    onStop: (f: (p: Record<string, unknown>) => void) => { cb = f; return () => { cb = null; }; },
    base: {} as ShadowRunnerBootDeps['base'],
  } as unknown as ShadowRunnerBootDeps;
  const h = startShadowFoldRunner(d);
  const stop = (iid: string, msg?: string) => {
    if (msg !== undefined && sessions.some((x) => x.id === iid)) {
      fs.appendFileSync(tpath(iid), JSON.stringify({ type: 'user', uuid: `request-${iid}`, message: { content: '[internal: context-budget handoff request, fold fold-T, request fold-T-r0; not from the operator]' } }) + '\n'
        + JSON.stringify({ type: 'assistant', uuid: `hu-${iid}-${msg.length}`, parentUuid: `request-${iid}`, message: { id: `h-${Math.random()}`, stop_reason: 'end_turn', content: [{ type: 'text', text: msg }] } }) + '\n'
        + JSON.stringify({ type: 'system', subtype: 'stop_hook_summary', uuid: 'summary', parentUuid: `hu-${iid}-${msg.length}` }) + '\n');
    }
    cb?.({ instar_session_id: iid, ...(msg ? { last_assistant_message: msg } : {}) });
  };
  return { h, stop, unsubscribed: () => cb === null };
}

const tick = () => new Promise((r) => setTimeout(r, 15));

beforeEach(() => { gen++; runs.length = 0; release = null; awaitedReply = undefined; onArmed = null; expectedParent = undefined; });

describe('startShadowFoldRunner', () => {
  it('a topic session\'s Stop runs one fold; its own next Stop is the handoff reply, never a second fold', async () => {
    const { h, stop } = harness();
    stop('live-a');
    await tick();
    expect(runs).toEqual([{ topicKey: '1' }]);
    expect(h.status().inFlight).toBe('1');
    stop('live-a', '{"schema":"fold-handoff/1"}'); // the handoff turn ends
    for (let i = 0; i < 100 && awaitedReply === undefined; i++) await tick();
    expect(awaitedReply).toBe('{"schema":"fold-handoff/1"}');
    expect(runs).toHaveLength(1);
  });

  async function transcriptRig() {
    const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fold-boot-')), 't.jsonl');
    let k = 0;
    const line = (type: string, text?: string) => JSON.stringify(type === 'user'
      ? { type, uuid: 'request', message: { content: text } }
      : { type, uuid: `u${k}`, parentUuid: 'request', message: { id: `r${k++}`, stop_reason: text === undefined ? 'tool_use' : 'end_turn', content: text === undefined ? [{ type: 'tool_use', name: 'Read' }] : [{ type: 'text', text }] } }) + '\n'
      + (type === 'assistant' && text !== undefined ? JSON.stringify({ type: 'system', subtype: 'stop_hook_summary', uuid: 'summary', parentUuid: `u${k - 1}` }) + '\n' : '');
    const commentary = () => JSON.stringify({ type: 'assistant', message: { id: `r${k++}`, stop_reason: 'tool_use', content: [{ type: 'text', text: "I'll check" }] } }) + '\n';
    const request = line('user', '[internal: context-budget handoff request, fold fold-T, request fold-T-r0; not from the operator]');
    let cb: ((p: Record<string, unknown>) => void) | null = null;
    const d = {
      stateDir: '/tmp/none', enabled: () => true,
      sessions: () => [{ id: 'live-a', tmuxSession: 'echo-1', telegramTopicId: 1, claudeSessionId: 'c-a', framework: 'claude-code' }],
      transcriptPath: () => file,
      onStop: (f: (p: Record<string, unknown>) => void) => { cb = f; return () => { cb = null; }; },
      base: {} as ShadowRunnerBootDeps['base'],
    } as unknown as ShadowRunnerBootDeps;
    const h = startShadowFoldRunner(d);
    const settle = async () => { for (let i = 0; i < 300 && awaitedReply === undefined; i++) await new Promise((r) => setTimeout(r, 10)); };
    const pause = (ms = 30) => new Promise((r) => setTimeout(r, ms));
    return { fs, file, line, commentary, request, stop: (p: Record<string, unknown> = { instar_session_id: 'live-a' }) => cb!(p), h, settle, pause };
  }

  it('the reply is the transcript text after this request, not the hook field the native path cuts to 200 characters', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.line('assistant', 'earlier turn'));
    r.stop();
    await r.pause();
    const whole = '{"schema":"fold-handoff/1","note":"' + 'n'.repeat(2000) + '"}';
    r.fs.appendFileSync(r.file, r.request + r.line('assistant', whole));
    r.stop({ instar_session_id: 'live-a', last_assistant_message: whole.slice(-200) });
    await r.settle();
    expect(awaitedReply).toBe(whole);
  });

  it('refuses to arm after the transcript advances beyond the clean Stop', async () => {
    const r = await transcriptRig();
    const prior = r.line('assistant', 'prior turn');
    const summary = prior.trimEnd().split('\n').at(-1)!;
    expectedParent = JSON.parse(summary).uuid;
    r.fs.writeFileSync(r.file, prior + r.line('user', 'intervening request'));
    r.stop();
    await r.settle();
    expect(awaitedReply).toBe('ABORTED');
  });

  it('cancels an armed reply when the runner stops', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.line('assistant', 'prior turn'));
    const armed = new Promise<void>((resolve) => { onArmed = resolve; });
    r.stop();
    await armed;
    r.h.stop();
    await r.settle();
    expect(awaitedReply).toBeNull();
  });

  it('a stale handoff, a late Stop from the previous turn and a tool-only turn never answer; the genuine reply then does', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.line('assistant', '{"schema":"fold-handoff/1","stale":true}'));
    r.stop();
    await r.pause();
    r.stop(); // late Stop from the previous turn: the request is not in the transcript yet
    await r.pause();
    r.fs.appendFileSync(r.file, r.request + r.line('assistant'));
    r.stop(); // tool-only turn
    await r.pause();
    expect(awaitedReply).toBeUndefined();
    r.fs.appendFileSync(r.file, r.line('assistant', 'GENUINE'));
    r.stop();
    await r.settle();
    expect(awaitedReply).toBe('GENUINE');
  });

  it('an immediate reply right after arming is found (the wait is armed before the request is injected)', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.line('assistant', 'earlier'));
    onArmed = () => { r.fs.appendFileSync(r.file, r.request + r.line('assistant', 'IMMEDIATE')); r.stop(); };
    r.stop();
    await r.settle();
    expect(awaitedReply).toBe('IMMEDIATE');
  });

  it('a Stop that arrives while an earlier read is in flight triggers one re-read (the genuine Stop is not lost)', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.line('assistant', 'earlier'));
    r.stop();
    await r.pause();
    r.stop(); // a delayed Stop starts a read that will find nothing
    r.fs.appendFileSync(r.file, r.request + r.line('assistant', 'REPLY')); // the reply lands during that read
    r.stop(); // the genuine Stop arrives mid-read and is folded into one re-read; no third Stop follows
    await r.settle();
    expect(awaitedReply).toBe('REPLY');
    expect(runs).toHaveLength(1);
  });

  it('a late Stop arriving while the request turn is mid-tool-call does not take its commentary as the reply', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.line('assistant', 'earlier'));
    r.stop();
    await r.pause();
    r.fs.appendFileSync(r.file, r.request + r.commentary());
    r.stop(); // the late Stop of the previous turn
    await r.pause(60);
    expect(awaitedReply).toBeUndefined();
    r.fs.appendFileSync(r.file, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'x' }] } }) + '\n' + r.line('assistant', 'FINAL'));
    r.stop();
    await r.settle();
    expect(awaitedReply).toBe('FINAL');
  });

  it('a reply written as two records with a Stop between the appends is taken whole', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.line('assistant', 'earlier'));
    r.stop();
    await r.pause();
    const rec = (text: string, uuid: string) => JSON.stringify({ type: 'assistant', uuid, parentUuid: uuid === 'sp1' ? 'request' : 'sp1', message: { id: 'split', stop_reason: 'end_turn', content: [{ type: 'text', text }] } }) + '\n';
    r.fs.appendFileSync(r.file, r.request + rec('part one', 'sp1'));
    r.stop(); // between the two appends
    setTimeout(() => r.fs.appendFileSync(r.file, rec('part two', 'sp2') + JSON.stringify({ type: 'system', subtype: 'stop_hook_summary', uuid: 'summary', parentUuid: 'sp2' }) + '\n'), 600);
    for (let i = 0; i < 200 && awaitedReply === undefined; i++) await new Promise((res) => setTimeout(res, 10));
    expect(awaitedReply).toBe('part one\n\npart two');
  });

  it('one Stop whose transcript record lands a moment later is still answered (lag re-read, no second Stop)', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.line('assistant', 'earlier'));
    r.stop();
    await r.pause();
    r.fs.appendFileSync(r.file, r.request);
    r.stop(); // the genuine Stop, before its record is visible
    setTimeout(() => r.fs.appendFileSync(r.file, r.line('assistant', 'LAGGED')), 400);
    for (let i = 0; i < 200 && awaitedReply === undefined; i++) await new Promise((res) => setTimeout(res, 10));
    expect(awaitedReply).toBe('LAGGED');
  });

  it('records written before the wait was armed never count, even a copy of the request header with a reply', async () => {
    const r = await transcriptRig();
    r.fs.writeFileSync(r.file, r.request + r.line('assistant', 'OLD REPLY TO A PASTED HEADER'));
    r.stop(); // arms the wait: everything above is before the recorded length
    await r.pause(400);
    expect(awaitedReply).toBeUndefined();
    r.fs.appendFileSync(r.file, r.request + r.line('assistant', 'NEW'));
    r.stop();
    await r.settle();
    expect(awaitedReply).toBe('NEW');
  });

  it('when the transcript length cannot be read at arm time, nothing is injected or accepted', async () => {
    const r = await transcriptRig();
    // no transcript file yet: the boundary is unknown
    r.stop();
    await r.settle();
    expect(awaitedReply).toBe('ABORTED');
  });

  it('one fold per machine at a time: another topic\'s Stop while one runs is ignored, never queued', async () => {
    const { h, stop } = harness();
    stop('live-a');
    await tick();
    stop('live-b');
    await tick();
    expect(runs).toEqual([{ topicKey: '1' }]);
    stop('live-a', 'reply'); for (let i = 0; i < 100 && awaitedReply === undefined; i++) await tick();
    release!(); await tick(); await tick();
    expect(h.status().inFlight).toBeNull();
    stop('live-b'); await tick();
    expect(runs.map((r) => r.topicKey)).toEqual(['1', '2']);
  });

  it('switch off, a Codex session, a job without a topic, or an unknown session ⇒ nothing', async () => {
    const off = harness({ enabled: false });
    off.stop('live-a'); await tick();
    const on = harness();
    on.stop('codex-c'); on.stop('job-d'); on.stop('nobody'); on.stop(''); await tick();
    expect(runs).toEqual([]);
  });

  it('stop() unsubscribes and releases a waiting runner', async () => {
    const { h, stop, unsubscribed } = harness();
    stop('live-a'); await tick();
    h.stop();
    await tick();
    expect(awaitedReply).toBeNull();
    expect(unsubscribed()).toBe(true);
  });
});
