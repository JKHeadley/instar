// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
// safe-git-allow: test file — no git calls.
/**
 * e2e — the shadow fold runner is ALIVE on the production trigger path
 * (context-budget-layered-summaries §16 Phase 2; slice P2-4b):
 *  1. startShadowFoldRunner (the boot wiring server.ts calls) with the REAL
 *     runner, coordinator, layer store, handoff/packet/probe/grade/answerer
 *     modules, and an EventEmitter in the hook receiver's place: a topic
 *     session's Stop event produces a graded shadow fold, the record ends
 *     `aborted` by design, no carrier is left, and the record is readable.
 *  2. WIRED: server.ts starts the runner after the AgentServer, behind the
 *     dev-gated switch read on every trigger, and gives the fold coordinator
 *     the pool-live ownership record and mesh identity.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startShadowFoldRunner, type ShadowRunnerBootDeps } from '../../src/monitoring/foldShadowRunnerBoot.js';
import type { ShadowRunnerDeps, LiveTopicSession } from '../../src/monitoring/foldShadowRunner.js';
import { buildFoldCoordinator } from '../../src/monitoring/foldCoordinatorBoot.js';
import { FoldRecordStore } from '../../src/monitoring/FoldCoordinator.js';
import { LayerStore, rowRefFor, type LayerMeta } from '../../src/monitoring/contextLayers/LayerStore.js';
import { buildContextLayers } from '../../src/monitoring/contextLayers/contextLayersBoot.js';
import { TopicLayerBudget } from '../../src/monitoring/contextLayers/layerCadence.js';
import { LayerTicker, DEFAULT_SILENCE_MS } from '../../src/monitoring/contextLayers/layerTicker.js';
import { computeContextBudgetMetrics } from '../../src/monitoring/contextBudgetMetrics.js';
import { foldMarkerPath, listFoldMarkers } from '../../src/monitoring/foldMarker.js';
import { listStagedFoldPackets } from '../../src/monitoring/foldPacket.js';
import { foldAnswersFile, readShadowFolds, summarizeShadowFolds } from '../../src/monitoring/foldShadowLog.js';
import { projectNativeHookEvent } from '../../src/monitoring/NativeHookEvents.js';
import { HANDOFF_SCHEMA } from '../../src/monitoring/foldHandoff.js';
import { finalAssistantText } from '../../src/scheduler/jobTranscriptEvidence.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { settleReply } from '../helpers/foldCallFixtures.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OP = 'tests/e2e/context-budget-fold-shadow-alive.test.ts';
const T = '141133';
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP }); });

const HANDOFF_REPLY = JSON.stringify({ schema: HANDOFF_SCHEMA, finished: [{ fromMessageId: 1, toMessageId: 4, outcome: 'Built the store.', artifacts: [] }], stillNeeded: [{ text: 'Never cut an operator quote.', origin: 'user' }], openThreads: ['wire the probe'], nextStep: 'Open the PR.', background: 'none', decisions: [] });

const meta = (): LayerMeta => ({ author: { sessionId: 's1', machine: 'm1', model: 'opus', kind: 'derived' }, asOf: { at: Date.UTC(2026, 10, 20, 12), lastMessageId: 6 } });
const ts = (i: number) => new Date(Date.UTC(2026, 10, 20, 10, i)).toISOString();

const SESSION: LiveTopicSession = { topicKey: T, tmuxSession: 'echo-141133', instarSessionId: 'live-sess-1', claudeSessionId: 'c-1', framework: 'claude-code', model: 'opus' };

/** An entry of the live context, as the transcript reader returns it. */
const passage = (entryId: string, text: string, timestamp: string | null) => ({ entryId, kind: 'agent-prose' as const, text, messageIds: [], isError: false, hasFilePath: false, timestamp, toolName: null });

/** What somebody said that no note holds: long enough to be asked about by itself. */
const SAID = `The second import failed because the lock file was older than the store: ${'details '.repeat(25)}`;
/** With the harness's two and the one on a single passage: a quiz of eleven questions. */
const extraQuestions = Array.from({ length: 8 }, (_, i) => ({ type: 'constraint', source: 'span', sourceRef: null, spanIndex: 0, sample: 'named', question: `What must never be cut, in case ${i}?`, expected: 'An operator quote must never be cut.', referenceEntryIds: ['e1'] }));

function harness(o: { handoffReply?: string | null; noJudge?: boolean; clean?: boolean; estimateOk?: boolean } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-')); dirs.push(root);
  const stateDir = path.join(root, '.instar');
  fs.mkdirSync(stateDir);
  const store = new LayerStore({ stateDir, liveSecrets: () => [] });
  const rows = new Map<number, { text: string; fromUser: boolean }>([
    [1, { text: 'Build the context budget.', fromUser: true }], [2, { text: 'On it.', fromUser: false }],
    [3, { text: 'Never cut an operator quote.', fromUser: true }], [4, { text: 'Store built.', fromUser: false }],
    [5, { text: 'What next?', fromUser: true }], [6, { text: 'The probe.', fromUser: false }],
  ]);
  for (const [id, r] of rows) if (r.fromUser) store.writeProtected(T, 'u', `m-${id}`, [rowRefFor(id, r.text)], meta(), { label: 'operator', authority: 'operator', rowId: id, at: Date.parse(ts(id)) });
  store.writeProtected(T, 'anchor', 'current', [rowRefFor(1, rows.get(1)!.text)], { ...meta(), status: 'anchored' }, { at: [Date.parse(ts(1))], skippedGreetings: 0 });
  store.writeDerived(T, 'h1', 'current', { goal: 'Phase 2.' }, { ...meta(), status: 'live' });
  const coordinator = buildFoldCoordinator({ stateDir, runningTopicSessions: () => [{ topicKey: T }], poolPlacementLive: () => false, inboundQueueLive: () => true, topicRowsPresent: () => true, sentinelHeartbeatFresh: () => true, layerKindPresent: () => true }).coordinator;
  const events: string[] = [];
  const holds = new Set<string>();
  const inboundHeld = new Set<string>();
  const handoff = { schema: HANDOFF_SCHEMA, finished: [{ fromMessageId: 1, toMessageId: 4, outcome: 'Built the store.', artifacts: [] }], stillNeeded: [{ text: 'Never cut an operator quote.', origin: 'user' }], openThreads: ['wire the probe'], nextStep: 'Open the PR.', background: 'none', decisions: [] };
  const model: IntelligenceProvider = {
    evaluate: async (prompt, opts) => {
      const c = (opts as { attribution?: { component?: string } })?.attribution?.component;
      events.push(`model ${c}`);
      if (c === 'FoldAudit') return '{"verdict":"accept","questions":[],"protectedDefect":false}';
      if (prompt.includes('You write held-out probe questions')) return JSON.stringify({ questions: [{ type: 'constraint', source: 'span', sourceRef: null, spanIndex: 0, sample: 'named', question: 'What must never be cut?', expected: 'An operator quote must never be cut.', referenceEntryIds: ['e1'] }, { type: 'open-thread', source: 'open-thread', sourceRef: '0', spanIndex: null, sample: 'named', question: 'What is open?', expected: 'Wiring the probe.', referenceEntryIds: ['e1'] }, ...extraQuestions] });
      if (prompt.includes('You write quiz questions about single passages')) return JSON.stringify({ questions: [{ type: 'detail', question: 'Why did the second import fail?', expected: 'The lock file was older than the store.', referenceEntryIds: ['e2'] }] });
      if (prompt.includes('You check quiz questions')) return settleReply(prompt);
      return '{"grade":"retained","absent":false,"reason":"ok"}';
    },
  };
  const answerTranscript = path.join(root, 'answer.jsonl');
  fs.writeFileSync(answerTranscript, JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'PLACEHOLDER', answer: 'x' }] }) }] } }));
  const d: ShadowRunnerDeps = {
    stateDir, enabled: () => true, now: () => Date.now(),
    coordinator,
    holds: { write: (t, f) => { holds.add(`${t}/${f}`); events.push('hold'); return true; }, release: (t, f) => { if (holds.delete(`${t}/${f}`)) events.push('hold-released'); } },
    inbound: { holdForFold: (_t, f) => { inboundHeld.add(f); events.push('inbound-held'); return true; }, releaseFold: (f) => { if (inboundHeld.delete(f)) events.push('inbound-released'); }, waiting: () => 0 },
    session: {
      exists: () => true, paneIdle: async () => (o.clean === false ? false : true), liveToolShell: () => false, liveHelpers: () => false, pendingInjection: () => false,
      inject: async (_s, text) => { events.push(`inject ${text.slice(0, 40)}`); return true; },
      awaitTurnEnd: async () => (o.handoffReply === undefined ? JSON.stringify(handoff) : o.handoffReply),
    },
    transcript: { read: async () => '{"type":"assistant","uuid":"e-last","message":{"content":[]}}', lastEntryId: () => 'e-last', openBackgroundTasks: () => 0 },
    nextCheckInAt: () => null,
    estimate: () => (o.estimateOk === false ? { status: 'unknown', reason: 'the live context size is behind the ledger poller' } : { status: 'ok', cost: 100, savingPerTurn: 50, breakEvenTurns: 2, expectedRemainingTurns: 20, margin: 1.5, worthAsking: true, belowFloor: false, terms: { handoff: 1, sendBacks: 0, packetWrite: 1, fixed: 1 } }),
    messages: () => [...rows].map(([messageId, r]) => ({ messageId, fromUser: r.fromUser, text: r.text, at: ts(messageId) })),
    archivedEntryIds: () => new Set(['e1']),
    livePassages: async () => ({ entries: [passage('e1', 'Never cut an operator quote.', ts(3)), passage('e2', SAID, ts(6))], leftOut: 0 }),
    artifactSignals: () => ({ signals: [], mergedNotMentioned: [] }),
    packetInputs: () => ({ store, rows: { getRow: (_t, id) => { const r = rows.get(id); return r ? { text: r.text, timestamp: ts(id) } : null; }, countMessagesAfter: () => ({ total: 0, fromUser: 0 }), lastAgentMessage: () => ({ messageId: 6, timestamp: ts(6) }) }, intent: null, anchorText: 'Build the context budget.', ledgerText: '', ledgerItems: [], ledgerDecisions: [] }),
    intelligence: o.noJudge ? null : model,
    answerer: {
      stateDir, port: 4042,
      spawn: async (opts) => {
        // The live session must already be released when the answerer starts.
        events.push(`answerer-spawn live-marker=${fs.existsSync(foldMarkerPath(stateDir, SESSION.instarSessionId)!)} holds=${holds.size} inbound=${inboundHeld.size}`);
        const ids = [...opts.prompt.matchAll(/^- \[([^\]]+-q\d+)\]/gm)].map((m) => m[1]);
        fs.writeFileSync(answerTranscript, JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: JSON.stringify({ answers: ids.map((id) => ({ id, answer: 'An operator quote must never be cut.' })) }) }] } }));
        return { id: opts.instarSessionId, tmuxSession: opts.name };
      },
      isAlive: () => false, kill: async () => undefined,
      issueToken: () => `mps_${'t'.repeat(43)}`, revokeTokens: () => undefined,
      findTranscript: () => answerTranscript, finalText: finalAssistantText,
    },
  };
  return { d, stateDir, events };
}


describe('the shadow fold runner on the production trigger path', () => {
  it('a topic session\'s Stop events drive a graded shadow fold end to end', async () => {
    const h = harness();
    const hooks = new EventEmitter();
    const raw = { id: SESSION.instarSessionId, tmuxSession: SESSION.tmuxSession, telegramTopicId: Number(T), claudeSessionId: 'c-1', framework: 'claude-code', model: 'opus' };
    const d = h.d as ShadowRunnerDeps;
    const transcript = path.join(h.stateDir, 'live-transcript.jsonl');
    // A large conversation with a steady pace, as its transcript tells it, while the token ledger is behind.
    for (let i = 0; i < 20; i++) fs.appendFileSync(transcript, `${JSON.stringify({ type: 'assistant', uuid: i === 19 ? 'e-last' : i === 18 ? 'e1' : i === 17 ? 'e2' : `e-${i}`, requestId: `r-${i}`, timestamp: i === 18 ? ts(3) : i === 17 ? ts(6) : new Date(Date.now() - (20 - i) * 60_000).toISOString(), message: { content: i === 18 ? [{ type: 'text', text: 'Never cut an operator quote.' }] : i === 17 ? [{ type: 'text', text: SAID }] : [], usage: { input_tokens: 5, cache_read_input_tokens: 399_000, cache_creation_input_tokens: 995 } } })}\n`);
    const runner = startShadowFoldRunner({
      stateDir: h.stateDir, enabled: () => true, sessions: () => [raw], transcriptPath: () => transcript, restMs: 0,
      onStop: (cb) => { hooks.on('Stop', cb); return () => { hooks.off('Stop', cb); }; },
      base: {
        coordinator: d.coordinator, holds: d.holds, inbound: d.inbound, nextCheckInAt: d.nextCheckInAt, messages: d.messages,
        archivedEntryIds: d.archivedEntryIds, artifactSignals: d.artifactSignals, packetInputs: d.packetInputs, intelligence: d.intelligence,
        sessionOps: { exists: () => true, workState: async () => 'idle', hasLiveToolShell: () => false, hasActiveSubagents: () => false, pendingInjection: () => false, inject: () => { setTimeout(() => {
          // As in production: the whole answer stands in the transcript, the Stop event brings what the hook route leaves of it.
          fs.appendFileSync(transcript, `${JSON.stringify({ type: 'assistant', uuid: 'e-reply', timestamp: new Date().toISOString(), message: { content: [{ type: 'text', text: HANDOFF_REPLY }] } })}\n`);
          hooks.emit('Stop', projectNativeHookEvent({ hook_event_name: 'Stop', session_id: 'c-1', last_assistant_message: HANDOFF_REPLY }, { instarSessionId: SESSION.instarSessionId }).event);
        }, 5); return true; } },
        // As on a real machine: the archive knows none of the messages.
        archive: { spansForMessage: () => [], readSpan: () => null },
        packetTokens: () => 2_000,
        answerer: d.answerer,
      } as unknown as ShadowRunnerBootDeps['base'],
    });
    // Turn ends until the 1-in-3 sample asks; the handoff turn's own Stop is the reply.
    for (let i = 0; i < 12 && readShadowFolds(h.stateDir).length === 0; i++) {
      hooks.emit('Stop', { instar_session_id: SESSION.instarSessionId });
      await new Promise((r) => setTimeout(r, 20)); // the rest (0 ms here) passes
      for (let w = 0; w < 50 && runner.status().inFlight !== null; w++) await new Promise((r) => setTimeout(r, 20));
    }
    runner.stop();
    const rows = readShadowFolds(h.stateDir);
    expect(rows.map((r) => [r.outcome, r.reason])).toEqual([['graded', null]]);
    expect(summarizeShadowFolds(rows)).toMatchObject({ graded: 1, lostRate: 0, lostRateRaw: 0, counted: { grader: 4, folds: 1, ungraded: 0 } });
    // The quiz drew on the conversation's own transcript.
    expect(rows[0].probe).toMatchObject({ coverage: { entries: 2 }, independent: 1, unsettled: { named: 0, independent: 0 } });
    expect(rows[0].questions!.map((q) => q.basis)).toContain('raw');
    // What a person needs to check a grade is kept beside the log, one line for each question.
    expect(fs.readFileSync(foldAnswersFile(h.stateDir), 'utf-8').trim().split('\n')).toHaveLength(rows[0].questions!.length);
    expect(new FoldRecordStore(h.stateDir).list(T).map((r) => [r.state, r.reason])).toEqual([['aborted', 'shadow-graded']]);
    expect(listStagedFoldPackets(h.stateDir)).toEqual([]);
    expect(listFoldMarkers(h.stateDir)).toEqual([]);
    expect(h.events.find((e) => e.startsWith('answerer-spawn'))).toBe('answerer-spawn live-marker=false holds=0 inbound=0');
  }, 60_000);

  it('WIRED: server.ts starts the runner after the AgentServer, behind the dev-gated switch, with pool-live ownership', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/commands/server.ts'), 'utf-8');
    const agentServer = src.indexOf('const server = new AgentServer(');
    const runner = src.indexOf("await import('../monitoring/foldShadowRunnerBoot.js')");
    expect(agentServer).toBeGreaterThan(0);
    expect(runner).toBeGreaterThan(agentServer);
    expect(src).toContain("shadowGate(liveConfig.get<boolean | undefined>('contextBudget.fold.shadow', undefined), config)");
    expect(src).toContain('onStop: (cb) => wireShadowFoldStop(hookEventReceiver, cb),');
    expect(src).toContain('ledger = () => server.getTokenLedger()');
    expect(src).toContain('issueToken: (id, t) => _memoryPrivacyWired.issueFoldProbeToken(id, t)');
    const coordBuild = src.indexOf("await import('../monitoring/foldCoordinatorBoot.js')");
    const ownerFn = src.indexOf('const foldOwnershipRecord = (k: string) => {', coordBuild);
    expect(ownerFn).toBeGreaterThan(coordBuild);
    expect(src.slice(ownerFn, ownerFn + 600)).toContain('sessionOwnershipRegistry?.read(k)');
    const build = src.indexOf('const built = buildFoldCoordinator({', ownerFn);
    const sweep = src.indexOf('built.coordinator.recoverPendingFolds()', build);
    expect(src.slice(build, sweep)).toContain('ownershipRecord: foldOwnershipRecord');
    expect(src.slice(build, sweep)).toContain('selfMachineId: foldSelfMachineId');
    // The ContextBudgetSentinel reads ownership by the same rule (before this, every topic was observe-only on a pool-live agent).
    expect(src).toContain('ownsTopic: (topicKey) => (poolLiveNow() ? poolLiveOwner(foldOwnershipRecord(topicKey), foldSelfMachineId()) : true)');
    // §10: the layer ticker skips the fold's lock windows (the internal handoff turn).
    const ticker = src.indexOf('_layerTicker = layerWiring.startTicker(');
    expect(ticker).toBeGreaterThan(0);
    expect(src.slice(ticker, ticker + 900)).toContain('lockWindows: (topicId) => readLockWindowsForTicker(config.stateDir, String(topicId))');
  });

  it('readout reports refused call kinds, last note time, and active silence without naming a conversation', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'readout-')); dirs.push(root);
    const stateDir = path.join(root, '.instar');
    fs.mkdirSync(stateDir);
    let now = Date.UTC(2025, 3, 14, 9, 0, 0);
    const layers = buildContextLayers({ stateDir, now: () => now });
    const transcriptFile = path.join(root, 'birch.jsonl');
    fs.writeFileSync(transcriptFile, JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } }) + '\n');
    const firstNoteAt = now;
    layers.spend.recordAttempt('turn', { called: true, updated: true, deferred: false, error: false });
    layers.spend.recordAttempt('tick', { called: true, updated: false, deferred: false, error: false, refused: true, refusalKind: 'no-answer' });
    let outcome: 'failed' | 'updated' = 'failed';
    const ticker = new LayerTicker({
      sessions: () => [{ topicId: 73456, sessionKey: 'birch-private-key', transcriptPath: transcriptFile, tmuxSession: 'birch-private' }],
      midTurn: () => false,
      budget: new TopicLayerBudget({ now: () => now }),
      now: () => now,
      baseMs: 60_000,
      initialLastNoteAt: layers.spend.lastNoteAt(),
      ingest: async () => outcome,
    });
    layers.attachTicker(ticker);
    await ticker.pass();
    fs.appendFileSync(transcriptFile, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'mended fence' }] } }) + '\n');
    const growAt = now + 5 * 60_000;
    now = growAt;
    await ticker.pass();
    now = growAt + DEFAULT_SILENCE_MS;
    await ticker.pass();
    const silent = computeContextBudgetMetrics({ layers, stateDir, ledger: null, now: () => now });
    expect(silent.extractorByDay[0].tick).toMatchObject({ attempts: 1, calls: 0, refused: 1, refusedByKind: { 'no-answer': 1 } });
    expect(silent.layerUpdate).toMatchObject({ lastNoteAt: firstNoteAt, silentSince: growAt });
    expect(JSON.stringify(silent.layerUpdate)).not.toMatch(/73456|birch-private/);
    outcome = 'updated';
    const resumedAt = now + 10 * 60_000;
    now = resumedAt;
    await ticker.pass();
    const resumed = computeContextBudgetMetrics({ layers, stateDir, ledger: null, now: () => now });
    expect(resumed.layerUpdate).toMatchObject({ lastNoteAt: resumedAt, silentSince: null });
  });
});
