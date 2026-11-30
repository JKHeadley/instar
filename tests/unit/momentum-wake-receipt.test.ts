/**
 * Project Momentum S10: the wake receipt matcher (docs/specs/project-momentum-s10-continuation.md §1, §2), cases C01-C17.
 *
 * Provenance: C01-C03 are the three cases of `tests/unit/managed-codex-stop-receipt.test.ts` from PR 3817 (commit
 * f1fcab80bb, branch salvage/managed-codex-stop-receipt), rewritten for the user-message shape. PR 3817 matched a marker
 * in the `HookPrompt` item of its managed Codex Stop hook; S10 does not carry that hook (CMT-2423), so wakes arrive as
 * ordinary user messages: Codex `response_item` user messages inside the `task_started` / `task_complete` envelope, and
 * Claude prompt records and `queued_command` attachments.
 *
 * Real modules throughout: the matcher, the real CodexRolloutTailer and ClaudeTranscriptReceipts over temp files, and the
 * real MomentumDeliveryLedger for the delivery rows (C17).
 */
import { describe, it, expect, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  allWakeMarkers, hasExactToken, lineMayMatter, feedCodexLine, feedClaudeLine, closeClaudeTurn, resolveReceipt, emptyScanState,
  s10EpisodeKey, stopgapDeliveryId, composerHmac,
  type TurnScan, type DeliveryRowView,
} from '../../src/core/MomentumWakeReceipt.js';
import { CodexRolloutTailer } from '../../src/core/MomentumCodexTurnEnds.js';
import { ClaudeTranscriptReceipts, deriveClaudeBinding, transcriptInsideProject, encodeClaudeCwd } from '../../src/core/MomentumClaudeTurnReceipts.js';
import { MomentumDeliveryLedger } from '../../src/core/MomentumDeliveryReservation.js';
import { wakeMarkers } from '../../src/core/MomentumWakeLedger.js';
import { wakeIntentId } from '../../src/core/MomentumStall.js';

const T0 = Date.parse('2026-11-29T18:00:00.000Z');
const ts = (ms: number) => new Date(ms).toISOString();
const W1 = 'a1b2c3d4e5f60718';
const W2 = 'f0e1d2c3b4a59687';
const WOLD = '0123456789abcdef';
const wake = (id: string) => `[momentum-wake ${id}]`;
const cosPrefix = (k: string) => `[chief-of-staff automated — not operator words; key ${k}]`;
const tmp = (p: string) => fs.mkdtempSync(path.join(os.tmpdir(), p));

// ── Codex rollout lines ──
const started = (turn: string, at = T0) => JSON.stringify({ type: 'event_msg', timestamp: ts(at), payload: { type: 'task_started', turn_id: turn } });
const complete = (turn: string, at = T0 + 60_000) => JSON.stringify({ type: 'event_msg', timestamp: ts(at), payload: { type: 'task_complete', turn_id: turn, last_agent_message: 'done' } });
const aborted = (at = T0 + 30_000) => JSON.stringify({ type: 'event_msg', timestamp: ts(at), payload: { type: 'turn_aborted', reason: 'interrupted' } });
const userMsg = (text: string, at = T0 + 1_000, legacyTurn?: string) => JSON.stringify({
  type: 'response_item', timestamp: ts(at),
  payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }], ...(legacyTurn !== undefined ? { internal_chat_message_metadata_passthrough: { turn_id: legacyTurn } } : {}) },
});
const asstMsg = (text: string, at = T0 + 2_000, role = 'assistant') => JSON.stringify({ type: 'response_item', timestamp: ts(at), payload: { type: 'message', role, content: [{ type: 'output_text', text }] } });

/** Feed lines into a Codex scanner and collect every closed turn. */
function codex(lines: string[], st = emptyScanState()): TurnScan[] {
  const out: TurnScan[] = [];
  for (const l of lines) { const c = feedCodexLine(st, l); if (c) out.push(c); }
  return out;
}

// ── Claude transcript lines ──
const S = 'c1a2b3c4-d5e6-4f70-8a9b-0c1d2e3f4a5b';
const prompt = (promptId: string | null, content: unknown, at = T0 + 1_000, extra: Record<string, unknown> = {}) => JSON.stringify({
  type: 'user', sessionId: S, ...(promptId ? { promptId } : {}), timestamp: ts(at), message: { role: 'user', content }, ...extra,
});
const queued = (text: string, at = T0 + 20_000, extra: Record<string, unknown> = {}) => JSON.stringify({ type: 'attachment', sessionId: S, timestamp: ts(at), attachment: { type: 'queued_command', prompt: text }, ...extra });
const claudeAsst = (text: string, at = T0 + 5_000) => JSON.stringify({ type: 'assistant', sessionId: S, timestamp: ts(at), message: { role: 'assistant', content: [{ type: 'text', text }] } });

function claude(lines: string[], stopAt = T0 + 60_000, st = emptyScanState()): TurnScan {
  for (const l of lines) feedClaudeLine(st, l, S);
  return closeClaudeTurn(st, stopAt);
}

/** Delivery rows keyed by id (and alias); `deliveringAt` is when the capturing machine wrote its `delivering` row. */
function rows(map: Record<string, Partial<DeliveryRowView> & { deliveringAt: number }>) {
  return (id: string) => {
    const r = map[id];
    return r ? { reservationId: r.reservationId ?? id, deliveringAt: r.deliveringAt, source: r.source ?? 'momentum' } : null;
  };
}

describe('momentum wake receipt — salvaged cases (PR 3817, commit f1fcab80bb), user-message shape', () => {
  it('C01: a fresh marker after the saved boundary is received; the older marker before the boundary is not', () => {
    const dir = tmp('pm-s10-c01-');
    const f = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(f, [started('t-old', T0 - 120_000), userMsg(`go ${wake(WOLD)}`, T0 - 110_000), complete('t-old', T0 - 100_000)].join('\n') + '\n');
    const tailer = new CodexRolloutTailer(path.join(dir, 'cursors'));
    const first = tailer.poll(f);
    expect(first.ends).toEqual([]); // first look starts at the end (the saved boundary)
    first.commit();
    fs.appendFileSync(f, [started('t-new'), userMsg(`go ${wake(W1)}`), complete('t-new')].join('\n') + '\n');
    const p = tailer.poll(f);
    expect(p.ends.map((e) => e.turnId)).toEqual(['t-new']);
    const scan = p.ends[0].scan!;
    expect(scan.markers.map((m) => m.id)).toEqual([W1]);
    const r = resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 }, [WOLD]: { deliveringAt: T0 - 115_000 } }));
    expect(r.result).toBe('received');
    expect(r.deliveries.map((d) => d.id)).toEqual([W1]);
  });

  it('C02: another turn, a partial marker, and a non-user record each give no receipt', () => {
    const backed = rows({ [W1]: { deliveringAt: T0 } });
    // Another turn: the marker landed in t1; t2 holds none.
    const [t1, t2] = codex([started('t1'), userMsg(wake(W1)), complete('t1'), started('t2', T0 + 70_000), userMsg('plain owner text', T0 + 71_000), complete('t2', T0 + 90_000)]);
    expect(resolveReceipt(t1, backed).result).toBe('received');
    expect(resolveReceipt(t2, backed)).toMatchObject({ result: 'none', deliveries: [] });
    // A partial marker: a prefix of the backed id is a different token, never a substring match.
    const [partial] = codex([started('t3'), userMsg(wake(W1.slice(0, 8))), complete('t3')]);
    expect(resolveReceipt(partial, backed)).toMatchObject({ result: 'none', deliveries: [], unbacked: [W1.slice(0, 8)] });
    const [suffixed] = codex([started('t4'), userMsg(`[momentum-wake ${W1}x]`), complete('t4')]);
    expect(suffixed.markers).toEqual([]);
    // A non-user record quoting the marker.
    const [asst] = codex([started('t5'), asstMsg(`I got ${wake(W1)}`), asstMsg(wake(W1), T0 + 3_000, 'developer'), complete('t5')]);
    expect(resolveReceipt(asst, backed)).toMatchObject({ result: 'none', deliveries: [] });
  });

  it('C03: the same delivery id twice in one turn and a malformed complete line give unknown; an incomplete last line waits', () => {
    const backed = rows({ [W1]: { deliveringAt: T0 } });
    const [dup] = codex([started('t1'), userMsg(wake(W1)), userMsg(`again ${wake(W1)}`, T0 + 2_000), complete('t1')]);
    expect(resolveReceipt(dup, backed)).toMatchObject({ result: 'unknown', unknownReason: 'duplicate-delivery-id' });
    const [dupOneText] = codex([started('t1b'), userMsg(`${wake(W1)} and ${wake(W1)}`), complete('t1b')]);
    expect(resolveReceipt(dupOneText, backed).result).toBe('unknown');
    const [malformed] = codex([started('t2'), `{"type":"response_item" ${wake(W1)} not json`, userMsg(wake(W1)), complete('t2')]);
    expect(malformed).toMatchObject({ scan: 'unknown', unknownReason: 'malformed-line' });
    expect(resolveReceipt(malformed, backed).result).toBe('unknown');

    // Incomplete last line: the tailer never reads it; the turn end arrives once the line completes.
    const dir = tmp('pm-s10-c03-');
    const f = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(f, '');
    const tailer = new CodexRolloutTailer(path.join(dir, 'cursors'));
    tailer.poll(f).commit();
    fs.appendFileSync(f, [started('t3'), userMsg(wake(W1))].join('\n') + '\n' + complete('t3'));
    const a = tailer.poll(f);
    expect(a.ends).toEqual([]);
    a.commit();
    fs.appendFileSync(f, '\n');
    const b = tailer.poll(f);
    expect(b.ends.map((e) => e.turnId)).toEqual(['t3']);
    expect(resolveReceipt(b.ends[0].scan!, backed).result).toBe('received');
  });
});

describe('momentum wake receipt — Codex envelope (§2)', () => {
  it('C04: a user message carrying W1 inside the task_started / task_complete envelope, with a delivery row: received {W1} for T', () => {
    const [scan] = codex([started('T'), userMsg(`continue ${wake(W1)}`, T0 + 1_500), complete('T')]);
    expect(scan).toMatchObject({ turnId: 'T', turnSeq: 1, turnOpenedAt: T0, turnEndAt: T0 + 60_000, scan: 'complete' });
    const r = resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 + 1_000 } }));
    expect(r).toMatchObject({ result: 'received', doubleNudge: false, unbacked: [] });
    expect(r.deliveries).toEqual([{ id: W1, source: 'momentum', markerAt: T0 + 1_500, kind: 'new-turn' }]);
  });

  it('C05: a legacy turn_id that disagrees with the open envelope, or a task_complete id that does not match, reads unknown', () => {
    const [legacyBad] = codex([started('T'), userMsg(wake(W1), T0 + 1_000, 'OTHER'), complete('T')]);
    expect(legacyBad).toMatchObject({ scan: 'unknown', unknownReason: 'legacy-turn-mismatch' });
    expect(legacyBad.markers).toEqual([]);
    const [legacyOk] = codex([started('T'), userMsg(wake(W1), T0 + 1_000, 'T'), complete('T')]);
    expect(legacyOk.scan).toBe('complete');
    expect(legacyOk.markers.map((m) => m.id)).toEqual([W1]);
    const [mismatch] = codex([started('T'), userMsg(wake(W1)), complete('X')]);
    expect(mismatch).toMatchObject({ scan: 'unknown', unknownReason: 'task-complete-mismatch' });
    expect(resolveReceipt(mismatch, rows({ [W1]: { deliveringAt: T0 } })).result).toBe('unknown');
    // A completion with no open envelope (the cursor started mid-turn) is unknown too.
    const [orphan] = codex([userMsg(wake(W1)), complete('T')]);
    expect(orphan).toMatchObject({ scan: 'unknown', unknownReason: 'no-open-envelope' });
    expect(orphan.markers).toEqual([]); // a user message outside any envelope binds to no turn
  });

  it('C06: a turn spanning three polls with the marker in the first keeps it in the cursor; the receipt lists W1 at task_complete', () => {
    const dir = tmp('pm-s10-c06-');
    const f = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(f, '');
    const cursors = path.join(dir, 'cursors');
    new CodexRolloutTailer(cursors).poll(f).commit();
    fs.appendFileSync(f, [started('T'), userMsg(wake(W1))].join('\n') + '\n');
    const p1 = new CodexRolloutTailer(cursors).poll(f); expect(p1.ends).toEqual([]); p1.commit();
    fs.appendFileSync(f, asstMsg('working on it') + '\n');
    const p2 = new CodexRolloutTailer(cursors).poll(f); expect(p2.ends).toEqual([]); p2.commit();
    fs.appendFileSync(f, complete('T') + '\n');
    const p3 = new CodexRolloutTailer(cursors).poll(f); // a fresh tailer each time: the state is in the cursor file
    expect(p3.ends).toHaveLength(1);
    expect(p3.ends[0]).toMatchObject({ turnId: 'T', turnSeq: 1 });
    expect(p3.ends[0].scan).toMatchObject({ scan: 'complete', turnOpenedAt: T0 });
    expect(resolveReceipt(p3.ends[0].scan!, rows({ [W1]: { deliveringAt: T0 } })).deliveries.map((d) => d.id)).toEqual([W1]);
  });

  it('C06 (R90): commitThrough(offset) saves the envelope state as of that offset, so a restart resumes inside the right turn', () => {
    const dir = tmp('pm-s10-r90-');
    const f = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(f, '');
    const cursors = path.join(dir, 'cursors');
    new CodexRolloutTailer(cursors).poll(f).commit();
    fs.appendFileSync(f, [started('T1'), userMsg(wake(W1)), complete('T1'), started('T2', T0 + 70_000), userMsg(wake(W2), T0 + 71_000), complete('T2', T0 + 90_000)].join('\n') + '\n');
    const p = new CodexRolloutTailer(cursors).poll(f);
    expect(p.ends.map((e) => [e.turnId, e.turnSeq])).toEqual([['T1', 1], ['T2', 2]]);
    p.commitThrough(p.ends[0].offset); // only T1 was queued before the "crash"
    const again = new CodexRolloutTailer(cursors).poll(f);
    expect(again.ends.map((e) => [e.turnId, e.turnSeq])).toEqual([['T2', 2]]);
    expect(again.ends[0].scan!.markers.map((m) => m.id)).toEqual([W2]);
    // An open envelope saved by commit() carries its markers into the next poll.
    fs.appendFileSync(f, [started('T3', T0 + 100_000), userMsg(wake(W1), T0 + 101_000)].join('\n') + '\n');
    const t = new CodexRolloutTailer(cursors);
    const open = t.poll(f); open.commit();
    expect(open.ends.map((e) => e.turnId)).toEqual(['T2']);
    expect(t.peekTurnAfter(f)).toBe('newer-turn'); // the cursor holds an open envelope
    fs.appendFileSync(f, complete('T3', T0 + 120_000) + '\n');
    const closed = t.poll(f);
    expect(closed.ends[0]).toMatchObject({ turnId: 'T3', turnSeq: 3 });
    expect(closed.ends[0].scan!.markers.map((m) => m.id)).toEqual([W1]);
  });

  it('C06: establish, cursorOf, sampleEnd and peekTurnAfter on the real tailer', () => {
    const dir = tmp('pm-s10-est-');
    const f = path.join(dir, 'rollout.jsonl');
    const t = new CodexRolloutTailer(path.join(dir, 'cursors'));
    expect(t.establish(f)).toBe(false); // no file: the binding stays in S7 mode
    expect(t.peekTurnAfter(f)).toBe('unknown');
    expect(t.sampleEnd(f)).toBeNull();
    fs.writeFileSync(f, [started('old'), complete('old')].join('\n') + '\n');
    expect(t.cursorOf(f)).toBeNull();
    expect(t.establish(f)).toBe(true);
    const size = fs.statSync(f).size;
    expect(t.cursorOf(f)).toMatchObject({ offset: size });
    expect(t.sampleEnd(f)).toMatchObject({ size });
    expect(t.establish(f)).toBe(true); // idempotent
    expect(t.peekTurnAfter(f)).toBe('none');
    fs.appendFileSync(f, asstMsg('a late line') + '\n');
    expect(t.peekTurnAfter(f)).toBe('none');
    fs.appendFileSync(f, started('next') + '\n');
    expect(t.peekTurnAfter(f)).toBe('newer-turn'); // an unread task_started
  });

  it('C10: an assistant quoting the wake text back is never a receipt (Codex)', () => {
    const [scan] = codex([started('T'), userMsg('plain owner message'), asstMsg(`You sent ${wake(W1)} and ${cosPrefix('telegram:150870:7:42')}`), complete('T')]);
    expect(scan.markers).toEqual([]);
    expect(resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 } })).result).toBe('none');
  });

  it('C15: a turn_aborted mid-turn, or a second task_started before task_complete, closes the open turn unknown', () => {
    const st = emptyScanState();
    const [ab] = codex([started('T'), userMsg(wake(W1)), aborted()], st);
    expect(ab).toMatchObject({ turnId: 'T', scan: 'unknown', unknownReason: 'turn-aborted' });
    expect(ab.markers.map((m) => m.id)).toEqual([W1]);
    expect(st.activeTurnId).toBeNull();
    const st2 = emptyScanState();
    const closed = codex([started('T1'), userMsg(wake(W1)), started('T2', T0 + 40_000), complete('T2', T0 + 50_000)], st2);
    expect(closed[0]).toMatchObject({ turnId: 'T1', scan: 'unknown', unknownReason: 'task-started-before-complete' });
    expect(closed[1]).toMatchObject({ turnId: 'T2', scan: 'complete', turnOpenedAt: T0 + 40_000 });
    // A turn_aborted with nothing open closes nothing.
    expect(codex([aborted()])).toEqual([]);
  });

  it('C15 (R84): through the tailer, an aborted turn carries its marker and its unknown into the next turn end, with no turnSeq gap', () => {
    const dir = tmp('pm-s10-r84-');
    const f = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(f, '');
    const t = new CodexRolloutTailer(path.join(dir, 'cursors'));
    t.poll(f).commit();
    fs.appendFileSync(f, [started('T1'), userMsg(wake(W1)), aborted(), started('T2', T0 + 40_000), complete('T2', T0 + 50_000)].join('\n') + '\n');
    const p = t.poll(f);
    expect(p.ends.map((e) => [e.turnId, e.turnSeq])).toEqual([['T2', 1]]);
    expect(p.ends[0].scan).toMatchObject({ scan: 'unknown', unknownReason: 'turn-aborted' });
    expect(p.ends[0].scan!.markers.map((m) => m.id)).toEqual([W1]);
    expect(resolveReceipt(p.ends[0].scan!, rows({ [W1]: { deliveringAt: T0 } })).result).toBe('unknown'); // the wake stays held
  });
});

describe('momentum wake receipt — Claude transcript (§2)', () => {
  it('C07: a prompt record with the marker, then the Stop: received {W1, kind new-turn} for that prompt\'s promptId', () => {
    const scan = claude([prompt('P1', `continue ${wake(W1)}`, T0 + 1_000)]);
    expect(scan).toMatchObject({ turnId: 'P1', turnSeq: 1, turnOpenedAt: T0 + 1_000, turnEndAt: T0 + 60_000, scan: 'complete' });
    const r = resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 } }));
    expect(r.result).toBe('received');
    expect(r.deliveries).toEqual([{ id: W1, source: 'momentum', markerAt: T0 + 1_000, kind: 'new-turn' }]);
    // Text blocks count the same as a string content.
    const blocks = claude([prompt('P2', [{ type: 'text', text: 'go ' }, { type: 'text', text: wake(W1) }])]);
    expect(blocks.markers.map((m) => m.id)).toEqual([W1]);
  });

  it('C07: a Stop with no open turn reads unknown; a new prompt id while a turn is open (a missed Stop) reads unknown and keeps the markers', () => {
    expect(claude([])).toMatchObject({ scan: 'unknown', unknownReason: 'no-open-turn', turnId: 'unknown' });
    const missed = claude([prompt('P1', wake(W1)), prompt('P2', 'next', T0 + 30_000)]);
    expect(missed).toMatchObject({ scan: 'unknown', unknownReason: 'missed-stop', turnId: 'P2' });
    expect(missed.markers.map((m) => m.id)).toEqual([W1]);
    // A malformed complete line inside the open turn is unknown, never none.
    expect(claude([prompt('P1', 'hi'), `{"promptId": broken ${wake(W1)}`])).toMatchObject({ scan: 'unknown', unknownReason: 'malformed-line' });
  });

  it('C08: the marker only inside a tool_result block, or in an assistant message, gives none', () => {
    const scan = claude([
      prompt('P1', 'plain owner text'),
      prompt('P1', [{ type: 'tool_result', tool_use_id: 'tu1', content: wake(W1) }], T0 + 3_000),
      claudeAsst(`Quoting ${wake(W1)}`),
    ]);
    expect(scan.scan).toBe('complete');
    expect(scan.markers).toEqual([]);
    expect(resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 } })).result).toBe('none');
  });

  it('C09: a record with another sessionId reads unknown', () => {
    const other = JSON.stringify({ type: 'user', sessionId: 'deadbeef-0000-4000-8000-000000000000', promptId: 'P1', timestamp: ts(T0 + 1_000), message: { role: 'user', content: wake(W1) } });
    const scan = claude([prompt('P1', 'hello'), other]);
    expect(scan).toMatchObject({ scan: 'unknown', unknownReason: 'session-mismatch' });
    expect(scan.markers).toEqual([]);
    const q = claude([prompt('P1', 'hello'), queued(wake(W1), T0 + 20_000, { sessionId: 'deadbeef-0000-4000-8000-000000000000' })]);
    expect(q.scan).toBe('unknown');
  });

  describe('C09: the server-derived binding and the Stop payload (real transcript files)', () => {
    function setup() {
      const root = tmp('pm-s10-c09-');
      const configHome = path.join(root, 'home');
      const cwd = path.join(root, 'work', 'my.project');
      const b = deriveClaudeBinding({ claudeSessionId: S, cwd, configHome })!;
      fs.mkdirSync(b.projectDir, { recursive: true });
      fs.writeFileSync(b.transcriptPath, prompt('P1', `go ${wake(W1)}`) + '\n');
      return { root, cwd, b, receipts: new ClaudeTranscriptReceipts(path.join(root, 'claude-cursors')) };
    }

    it('C09: the derived path encodes the cwd as Claude Code does; a bad or missing session id derives nothing', () => {
      const { b, cwd } = setup();
      expect(path.basename(b.transcriptPath)).toBe(`${S}.jsonl`);
      expect(path.basename(b.projectDir)).toBe(encodeClaudeCwd(cwd));
      expect(path.basename(path.dirname(b.projectDir))).toBe('projects');
      expect(encodeClaudeCwd('/Users/x/my.project')).toBe('-Users-x-my-project');
      expect(deriveClaudeBinding({ claudeSessionId: 'bad id!', cwd: '/x', configHome: '/h' })).toBeNull();
      expect(deriveClaudeBinding({ claudeSessionId: null, cwd: '/x', configHome: '/h' })).toBeNull();
      expect(deriveClaudeBinding({ claudeSessionId: S, cwd: null, configHome: '/h' })).toBeNull();
    });

    it('C09: matching payload values give the receipt; a differing session_id or transcript_path reads unknown (binding-mismatch)', () => {
      const ok = setup();
      const good = ok.receipts.scanAtStop(ok.b, { sessionId: S, transcriptPath: ok.b.transcriptPath }, T0 + 60_000);
      expect(good.bindingMismatch).toBe(false);
      expect(good.scan).toMatchObject({ turnId: 'P1', scan: 'complete' });
      expect(good.scan.markers.map((m) => m.id)).toEqual([W1]);
      expect(good.transcriptPath).toBe(ok.b.transcriptPath);

      const s1 = setup();
      const badId = s1.receipts.scanAtStop(s1.b, { sessionId: 'another-session-id-0000', transcriptPath: null }, T0 + 60_000);
      expect(badId.bindingMismatch).toBe(true);
      expect(badId.scan).toMatchObject({ scan: 'unknown', unknownReason: 'binding-mismatch' });

      const s2 = setup();
      const badPath = s2.receipts.scanAtStop(s2.b, { sessionId: S, transcriptPath: path.join(s2.root, 'elsewhere.jsonl') }, T0 + 60_000);
      expect(badPath.bindingMismatch).toBe(true);
      expect(badPath.scan.scan).toBe('unknown');
    });

    it('C09 (R79): a transcript whose realpath leaves its projects/<cwd> directory reads unknown', () => {
      const { root, b, receipts } = setup();
      const outside = path.join(root, 'outside.jsonl');
      fs.writeFileSync(outside, prompt('P1', wake(W1)) + '\n');
      SafeFsExecutor.safeRmSync(b.transcriptPath, { force: true, operation: 'tests/unit/momentum-wake-receipt.test.ts' });
      fs.symlinkSync(outside, b.transcriptPath);
      expect(transcriptInsideProject(b)).toBe(false);
      const r = receipts.scanAtStop(b, { sessionId: S, transcriptPath: b.transcriptPath }, T0 + 60_000);
      expect(r.scan).toMatchObject({ scan: 'unknown', unknownReason: 'transcript-outside-project' });
      expect(r.bindingMismatch).toBe(true);
    });

    it('C09: the cursor commits only on commit(); the next Stop reads from it and counts turnSeq on', () => {
      const { b, receipts } = setup();
      const first = receipts.scanAtStop(b, { sessionId: S, transcriptPath: null }, T0 + 60_000);
      expect(receipts.cursorOf(b.transcriptPath)).toBeNull();
      first.commit();
      expect(receipts.cursorOf(b.transcriptPath)).toMatchObject({ offset: fs.statSync(b.transcriptPath).size });
      fs.appendFileSync(b.transcriptPath, prompt('P2', `next ${wake(W2)}`, T0 + 70_000) + '\n');
      const second = receipts.scanAtStop(b, { sessionId: S, transcriptPath: null }, T0 + 90_000);
      expect(second.scan).toMatchObject({ turnId: 'P2', turnSeq: 2, scan: 'complete' });
      expect(second.scan.markers.map((m) => m.id)).toEqual([W2]);
      expect(second.backgroundTasksStarted).toBe(0);
    });

    it('C09: peekTurnAfter and catchUpIdle (the freshest-record rule and the sampled-offset catch-up)', () => {
      const { b, receipts } = setup();
      expect(receipts.peekTurnAfter(b)).toBe('unknown'); // no cursor yet
      expect(receipts.catchUpIdle(b)).toBe(false);
      receipts.scanAtStop(b, { sessionId: S, transcriptPath: null }, T0 + 60_000).commit();
      expect(receipts.peekTurnAfter(b)).toBe('none');
      expect(receipts.catchUpIdle(b)).toBe(true);
      fs.appendFileSync(b.transcriptPath, JSON.stringify({ type: 'system', subtype: 'stop_hook_summary', timestamp: ts(T0 + 61_000) }) + '\n');
      expect(receipts.peekTurnAfter(b)).toBe('none');
      expect(receipts.catchUpIdle(b)).toBe(true); // nothing in the tail is a turn: the cursor moves to the end
      expect(receipts.cursorOf(b.transcriptPath)!.offset).toBe(fs.statSync(b.transcriptPath).size);
      expect(receipts.sampleEnd(b.transcriptPath)).toMatchObject({ size: fs.statSync(b.transcriptPath).size });
      fs.appendFileSync(b.transcriptPath, prompt('P2', 'a new turn', T0 + 70_000) + '\n');
      expect(receipts.peekTurnAfter(b)).toBe('newer-turn');
      expect(receipts.catchUpIdle(b)).toBe(false);
    });
  });

  it('C10: an assistant quoting the wake text back is never a receipt (Claude)', () => {
    const scan = claude([prompt('P1', 'owner text'), claudeAsst(`Received ${wake(W1)} ${cosPrefix('telegram:150870:7:42')}`)]);
    expect(scan.markers).toEqual([]);
    expect(resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 } })).result).toBe('none');
  });

  it('C13: a queued_command attachment carrying W1 inside an open turn: received {W1, kind queued-mid-turn, markerAt = the attachment\'s time}', () => {
    const scan = claude([prompt('P1', 'owner opened this turn', T0 + 1_000), queued(`nudge ${wake(W1)}`, T0 + 20_000)]);
    expect(scan).toMatchObject({ turnId: 'P1', turnOpenedAt: T0 + 1_000, scan: 'complete' });
    const r = resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 + 15_000 } })); // delivered after the turn opened
    expect(r.result).toBe('received');
    expect(r.deliveries).toEqual([{ id: W1, source: 'momentum', markerAt: T0 + 20_000, kind: 'queued-mid-turn' }]);
    // With no open turn, a queued marker binds to nothing and the scan is unknown.
    expect(claude([queued(wake(W1))]).scan).toBe('unknown');
  });

  it('C14: compact summaries, transcript-only, sidechain, task-notification and non-human origin records carrying a marker give none', () => {
    const variants: Array<Record<string, unknown>> = [
      { isCompactSummary: true }, { isVisibleInTranscriptOnly: true }, { isSidechain: true },
      { origin: { kind: 'task-notification' } }, { origin: { kind: 'agent' } }, { origin: null }, { isMeta: true },
    ];
    for (const extra of variants) {
      const scan = claude([prompt('P1', 'plain owner text'), prompt('P1', wake(W1), T0 + 2_000, extra), queued(wake(W2), T0 + 3_000, extra.isMeta ? {} : extra)].filter((_, i) => i < 2 || !extra.isMeta));
      expect(scan.markers, JSON.stringify(extra)).toEqual([]);
      expect(resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 }, [W2]: { deliveringAt: T0 } })).result, JSON.stringify(extra)).toBe('none');
    }
    // An origin of kind human counts like any prompt.
    expect(claude([prompt('P1', wake(W1), T0 + 1_000, { origin: { kind: 'human' } })]).markers.map((m) => m.id)).toEqual([W1]);
    // A task-notification record with no turn open opens one, marked as a task-notification turn.
    const tn = claude([prompt('P9', 'background task finished', T0 + 1_000, { origin: { kind: 'task-notification' } })]);
    expect(tn).toMatchObject({ turnId: 'P9', taskNotification: true, scan: 'complete', markers: [] });
  });
});

describe('momentum wake receipt — markers, parsing and the delivery-row test', () => {
  it('C11: allWakeMarkers returns two wake markers, one Chief of Staff key and one episode marker in order; wakeMarkers is unchanged', () => {
    const k = 'telegram:150870:7:42';
    const text = `${cosPrefix(k)} [momentum-episode telegram:150870@29455] nudge ${wake(W1)} then ${wake(W2)}`;
    expect(allWakeMarkers(text)).toEqual([
      { kind: 'cos', id: k }, { kind: 'episode', id: 'telegram:150870@29455' }, { kind: 'wake', id: W1 }, { kind: 'wake', id: W2 },
    ]);
    expect(wakeMarkers(text)).toEqual({ episodeKey: 'telegram:150870@29455', wakeId: W1 }); // the ledger's first-only reader
    expect(allWakeMarkers('')).toEqual([]);
    expect(allWakeMarkers(`[momentum-wake XYZ12345]`)).toEqual([]); // not hex
    expect(allWakeMarkers(`[momentum-wake abc]`)).toEqual([]); // too short
    expect(allWakeMarkers(`[chief-of-staff automated - not operator words; key telegram:1:2:3]`)).toEqual([]); // a hyphen is not the em dash
  });

  it('C11: hasExactToken matches whole tokens only; lineMayMatter names the tokens worth parsing', () => {
    expect(hasExactToken('go marker-new now', 'marker-new')).toBe(true);
    expect(hasExactToken('go marker-newer now', 'marker-new')).toBe(false);
    expect(hasExactToken('marker', 'marker')).toBe(true);
    expect(hasExactToken('x', 'bad marker')).toBe(false);
    for (const t of ['[momentum-wake x', '[chief-of-staff automated', 'task_started', 'task_complete', 'turn_aborted', '"promptId"']) expect(lineMayMatter(`{${t}}`), t).toBe(true);
    expect(lineMayMatter('{"type":"response_item","payload":{"type":"reasoning"}}')).toBe(false);
  });

  it('C12: a line with none of the tokens is not parsed (a parse spy counts zero calls); envelope lines are still parsed', () => {
    const spy = vi.fn((s: string) => JSON.parse(s));
    const st = emptyScanState();
    feedCodexLine(st, asstMsg('nothing of note here'), spy);
    feedCodexLine(st, JSON.stringify({ type: 'response_item', payload: { type: 'reasoning', summary: [] } }), spy);
    expect(spy).toHaveBeenCalledTimes(0);
    feedCodexLine(st, started('T'), spy);
    expect(spy).toHaveBeenCalledTimes(1);
    feedCodexLine(st, userMsg(wake(W1)), spy);
    feedCodexLine(st, complete('T'), spy);
    expect(spy).toHaveBeenCalledTimes(3);

    const cspy = vi.fn((s: string) => JSON.parse(s));
    const cs = emptyScanState();
    feedClaudeLine(cs, claudeAsst('just talking'), S, cspy);
    feedClaudeLine(cs, JSON.stringify({ type: 'system', subtype: 'x', timestamp: ts(T0) }), S, cspy);
    expect(cspy).toHaveBeenCalledTimes(0);
    feedClaudeLine(cs, prompt('P1', 'hello'), S, cspy); // carries "promptId"
    expect(cspy).toHaveBeenCalledTimes(1);
    expect(cs.activeTurnId).toBe('P1');
  });

  it('C16: a marker with no delivery row, or with markerAt before its delivery row, is not counted (unbacked-marker evidence)', () => {
    const [scan] = codex([started('T'), userMsg(`${wake(W1)} ${wake(W2)}`, T0 + 1_000), complete('T')]);
    const noRow = resolveReceipt(scan, () => null);
    expect(noRow).toMatchObject({ result: 'none', deliveries: [], unbacked: [W1, W2] });
    const tooEarly = resolveReceipt(scan, rows({ [W1]: { deliveringAt: T0 + 5_000 }, [W2]: { deliveringAt: T0 + 1_000 } }));
    expect(tooEarly.unbacked).toEqual([W1]);
    expect(tooEarly.deliveries.map((d) => d.id)).toEqual([W2]); // markerAt equal to the row counts
    // Adopted after a fenced takeover: the time test is against the fence instead.
    const adopted = (fencedAt: number) => () => ({ reservationId: W1, deliveringAt: T0 + 9_999_999, source: 'momentum' as const, adopted: true, fencedAt });
    const [one] = codex([started('T'), userMsg(wake(W1), T0 + 1_000), complete('T')]);
    expect(resolveReceipt(one, adopted(T0)).result).toBe('received');
    expect(resolveReceipt(one, adopted(T0 + 2_000)).unbacked).toEqual([W1]);
    // An episode-only marker is evidence, never a delivery.
    const [ep] = codex([started('T'), userMsg('[momentum-episode telegram:1@5]'), complete('T')]);
    expect(resolveReceipt(ep, () => null)).toMatchObject({ result: 'none', deliveries: [], episodeKeys: ['telegram:1@5'] });
  });

  it('C17: wakeIntentId is deterministic (every machine, any lease successor); the CoS key X backs a cos reservation and a momentum alias', async () => {
    expect(wakeIntentId('telegram:150870@29455', 1)).toBe(wakeIntentId('telegram:150870@29455', 1));
    expect(wakeIntentId('telegram:150870@29455', 1)).toMatch(/^[0-9a-f]{32}$/);
    expect(wakeIntentId('telegram:150870@29455', 2)).not.toBe(wakeIntentId('telegram:150870@29455', 1));
    expect(s10EpisodeKey('telegram:150870', 'turn-a')).toBe(s10EpisodeKey('telegram:150870', 'turn-a'));
    expect(s10EpisodeKey('telegram:150870', 'turn-a')).not.toBe(s10EpisodeKey('telegram:150870', 'turn-b'));
    expect(stopgapDeliveryId('ep', 1)).toMatch(/^[0-9a-f]{32}$/);
    expect(stopgapDeliveryId('ep', 1)).not.toBe(stopgapDeliveryId('ep', 2));

    let now = T0;
    const ledger = new MomentumDeliveryLedger(tmp('pm-s10-c17-'), { machineId: 'm1', now: () => now });
    const X = 'telegram:150870:7:42';
    const W = wakeIntentId('telegram:150871@29455', 1);
    const rowFor = (id: string) => { const r = ledger.rowFor(id); return r ? { reservationId: r.reservationId, deliveringAt: r.deliveringAt, source: r.source, adopted: r.adopted, ...(r.fencedAt !== null ? { fencedAt: r.fencedAt } : {}) } : null; };
    // A cos reservation under X.
    ledger.setMode('telegram:150870', 's10');
    const g1 = ledger.reserve({ bindingKey: 'telegram:150870', deliveryId: X, source: 'cos' });
    expect(g1).toMatchObject({ outcome: 'reserved' });
    ledger.markDelivering('telegram:150870', X, (g1 as { generation: number }).generation);
    now += 1_000;
    const [cosTurn] = codex([started('T'), userMsg(`${cosPrefix(X)}\nback to the goal`, now), complete('T', now + 30_000)]);
    expect(resolveReceipt(cosTurn, rowFor).deliveries).toEqual([{ id: X, source: 'cos', markerAt: now, kind: 'new-turn' }]);
    // A Momentum-originated restart: the reservation is W, with the executor key X2 as its alias.
    const X2 = 'telegram:150871:7:43';
    ledger.setMode('telegram:150871', 's10');
    const g2 = ledger.reserve({ bindingKey: 'telegram:150871', deliveryId: W, source: 'momentum', aliases: [X2] });
    ledger.markDelivering('telegram:150871', W, (g2 as { generation: number }).generation);
    now += 1_000;
    const [aliasTurn] = codex([started('T2'), userMsg(`${cosPrefix(X2)} please continue`, now), complete('T2', now + 30_000)]);
    expect(resolveReceipt(aliasTurn, rowFor).deliveries).toEqual([{ id: W, source: 'momentum', markerAt: now, kind: 'new-turn' }]);
  });

  it('C17: composerHmac normalises line endings and one trailing newline, and depends on the key', () => {
    expect(composerHmac('a\r\nb\n', 'k')).toBe(composerHmac('a\nb', 'k'));
    expect(composerHmac('a\rb', 'k')).toBe(composerHmac('a\nb', 'k'));
    expect(composerHmac('a', 'k')).not.toBe(composerHmac('a', 'k2'));
    expect(composerHmac('a', 'k')).toMatch(/^[0-9a-f]{64}$/);
  });
});
