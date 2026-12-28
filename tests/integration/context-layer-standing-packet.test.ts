// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
/**
 * Integration — the standing packet through the REAL AgentServer and routes,
 * with a real TopicMemory (context-budget-layered-summaries §9.5, §9.7; Phase
 * 1 S10): `GET /topic/:id/standing-packet` reports sizes, sections and the
 * verifier's verdict and never the words; a protected reference whose hash no
 * longer matches its TopicMemory row fails verification, is never staged, and
 * is counted on `GET /context-budget/layers`; the capability index lists the
 * route; with the layers off the route is 503.
 */
import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildContextLayers } from '../../src/monitoring/contextLayers/contextLayersBoot.js';
import { wireStandingPacket } from '../../src/monitoring/contextLayers/standingPacketBoot.js';
import { readStandingPacketPointer, standingPacketDir } from '../../src/monitoring/contextLayers/standingPacket.js';
import { rowRefFor } from '../../src/monitoring/contextLayers/LayerStore.js';
import { UserCorpus } from '../../src/monitoring/contextLayers/userCorpus.js';
import { AnchorLedger, ledgerKeyFor } from '../../src/monitoring/contextLayers/anchorLedger.js';
import { TopicIntentStore, buildEvent, type EvidenceKind } from '../../src/core/TopicIntent.js';
import { PendingConfirmationManager } from '../../src/core/TopicIntentPendingConfirm.js';
import { TopicMemory } from '../../src/memory/TopicMemory.js';
import type { InstarConfig } from '../../src/core/types.js';

const OP = 'tests/integration/context-layer-standing-packet.test.ts';
const TOKEN = 'sp-it-token-0123456789abcdef01234';
const T = 141133;
const WORDS = 'OPERATOR-WORDS: the packet must never paraphrase me.';

describe('standing packet — real AgentServer', () => {
  const dirs: string[] = [];
  const servers: AgentServer[] = [];
  const mems: TopicMemory[] = [];
  const stops: Array<() => void> = [];
  afterEach(async () => {
    for (const s of stops.splice(0)) s();
    for (const s of servers.splice(0)) await s.stop();
    for (const m of mems.splice(0)) m.close();
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP });
  });

  async function boot(o: { layers: boolean }) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-it-')); dirs.push(root);
    const stateDir = path.join(root, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'sp-it' }));
    const config = {
      projectName: 'sp-it', projectDir: root, stateDir, port: 0, authToken: TOKEN, requestTimeoutMs: 10000, version: '0.0.0',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {}, secrets: { forceFileKey: true },
    } as unknown as InstarConfig;
    const sessions = [{ id: 'inst-1', telegramTopicId: T, framework: 'claude-code' }];
    const sessionManager = { listRunningSessions: () => sessions, getCachedRunningSessions: () => ({ count: 0, sessions: [] }), getSession: () => null, getSessionById: () => undefined, setClaudeSessionId: () => undefined };
    const topicMemory = new TopicMemory(stateDir); await topicMemory.open(); mems.push(topicMemory);
    topicMemory.insertMessage({ messageId: 1, topicId: T, text: WORDS, fromUser: true, timestamp: new Date(Date.UTC(2026, 10, 10, 10)).toISOString(), sessionName: null });
    topicMemory.insertMessage({ messageId: 2, topicId: T, text: 'second operator turn', fromUser: true, timestamp: new Date(Date.UTC(2026, 10, 10, 10, 2)).toISOString(), sessionName: null });
    const layers = o.layers ? buildContextLayers({ stateDir, authToken: TOKEN }) : undefined;
    if (layers) { const s = wireStandingPacket({ layers, stateDir, topicMemory, sessions: () => sessions, debounceMs: 60_000 }); stops.push(() => s.stop()); }
    const server = new AgentServer({ config, sessionManager: sessionManager as never, state: new StateManager(stateDir), topicMemory, contextLayers: layers });
    await server.start();
    servers.push(server);
    return { server, layers, stateDir, topicMemory };
  }

  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${TOKEN}`);
  const meta = { author: { sessionId: null, machine: 'm_it', model: null, kind: 'derived' as const }, asOf: { at: Date.now(), lastMessageId: 2 } };

  it('layers on: sizes, sections and a passing verdict, never the words; the route is in the capability index', async () => {
    const b = await boot({ layers: true });
    const store = b.layers!.store;
    store.writeProtected(String(T), 'u', 'm-1', [rowRefFor(1, WORDS)], meta, { label: 'operator', authority: 'operator', rowId: 1, at: Date.now() });
    store.writeProtected(String(T), 'anchor', 'current', [rowRefFor(1, WORDS)], { ...meta, status: 'anchored' }, { at: [Date.now()] });
    const app = b.server.getApp();
    const res = await auth(request(app).get(`/topic/${T}/standing-packet`));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ topicId: T, protectedRows: 1, reduced: false, verification: { ok: true, problems: [] }, budget: { deliveredMaxChars: 6000, hookLimitChars: 10_000 } });
    expect(res.body.sections.map((s: { key: string }) => s.key)).toEqual(['anchor', 'ledger', 'recent', 'h1', 'h2', 'h3', 'chunks', 'omitted']);
    expect(res.body.sections.find((s: { key: string }) => s.key === 'h1')).toMatchObject({ present: false, absent: true });
    expect(JSON.stringify(res.body)).not.toContain('OPERATOR-WORDS');
    expect(res.body.staged).toBeNull();                      // the view never stages; the debounced commit path does
    expect((await request(app).get(`/topic/${T}/standing-packet`)).status).toBe(401);
    const caps = await auth(request(app).get('/capabilities'));
    expect(JSON.stringify(caps.body)).toContain('GET /topic/:id/standing-packet');
  });

  it('shows on top the purpose he approved, else his own sentence an agent chose, else none; a sentence he did not write is not shown', async () => {
    const b = await boot({ layers: true });
    b.layers!.attachUserCorpus(new UserCorpus({ store: b.layers!.store, rows: b.topicMemory, isOperator: ({ senderKey }) => senderKey === 'telegram:42', machine: 'm_it' }));
    const say = (messageId: number, telegramUserId: number, origin?: 'imported') => b.topicMemory.insertMessage({ messageId, topicId: T + 1, text: 'Hello.\nWe should\nkeep the \u201clemon\u201d tree alive, always.', fromUser: true, telegramUserId, timestamp: '2026-11-10T04:30:00.000Z', sessionName: null, ...(origin ? { origin } : {}) });
    say(30, 42); say(31, 7); say(32, 42, 'imported');
    let approved: string | null = null;
    const stager = wireStandingPacket({
      layers: b.layers!, stateDir: b.stateDir, topicMemory: b.topicMemory, sessions: () => [], debounceMs: 60_000,
      approvedPurpose: (key) => (approved && key === `telegram:${T}` ? { status: 'resolved', projectId: 'garden', anchor: { revision: 1, purpose: approved, sourceMessages: [], done: [], outOfScope: [] } } : { status: 'missing' }),
    });
    stops.push(() => stager.stop());
    const top = () => {
      expect(stager.stageNow(String(T)).ok).toBe(true);
      return fs.readFileSync(path.join(standingPacketDir(b.stateDir), `${T}.md`), 'utf-8').split('--- ANCHOR: what this topic is for ---\n')[1].split('\n')[0];
    };
    const choose = (messageId: number) => fs.writeFileSync(path.join(b.stateDir, 'state', 'purpose-sentences.json'), JSON.stringify([{ topicId: T, messageTopicId: T + 1, messageId, words: 'keep the "lemon" tree alive' }]));
    fs.mkdirSync(path.join(b.stateDir, 'state'), { recursive: true });
    expect(top()).toBe('absent: no purpose is shown for this topic (none is recorded). Do not take its first message for one.');
    for (const his of [30, 32]) {
      choose(his);
      // The day where he lives, not the day in London.
      expect(top()).toBe(`"…keep the \u201clemon\u201d tree alive…" (the operator's own words, message ${his} of November 9, 2026 in conversation ${T + 1}; chosen by an agent, not approved by the operator as the purpose)`);
    }
    // Who asks what a session will see is told the same.
    const view = await auth(request(b.server.getApp()).get(`/topic/${T}/standing-packet`));
    expect(view.body.sections.find((s: { key: string }) => s.key === 'anchor')).toMatchObject({ present: true });
    choose(31);
    expect(top()).toBe('absent: no purpose is shown for this topic (the sentence chosen for it does not stand in message #31 of the operator). Do not take its first message for one.');
    choose(30);
    approved = 'A garden that lives.';
    expect(top()).toBe('Approved by the operator as the purpose: "A garden that lives."');
  });

  it('a protected reference that no longer matches its TopicMemory row fails verification, is never staged, and is counted', async () => {
    const b = await boot({ layers: true });
    const store = b.layers!.store;
    // The stored reference was taken from different text: the row in TopicMemory no longer matches it.
    store.writeProtected(String(T), 'u', 'm-2', [rowRefFor(2, 'what the operator wrote before an edit')], meta, { label: 'operator', authority: 'operator', rowId: 2, at: Date.now() });
    const r = b.layers!.standingPacket()!.stageNow(String(T));
    expect(r).toMatchObject({ ok: false, reason: 'verify-failed' });
    expect(readStandingPacketPointer(b.stateDir, String(T))).toBeNull();
    const app = b.server.getApp();
    const view = await auth(request(app).get(`/topic/${T}/standing-packet`));
    expect(view.body.verification.ok).toBe(false);
    expect(view.body.verification.problems).toContain('protected-hash-mismatch');
    const layers = await auth(request(app).get('/context-budget/layers'));
    expect(layers.body.standingPacket).toMatchObject({ verifyFailed: 1, staged: 0 });
  });

  it('of the lasting messages restored from an older record only the operator\'s own that still hold stand in the second text, named as restored, in the order of their time', async () => {
    const b = await boot({ layers: true });
    const uc = new UserCorpus({ store: b.layers!.store, rows: b.topicMemory, isOperator: ({ senderKey }) => senderKey === 'telegram:42', machine: 'm_it' });
    b.layers!.attachUserCorpus(uc);
    const restore = (messageId: number, minute: number, text: string, who: { telegramUserId?: number; forwarded?: boolean }, lasting = true) => {
      b.topicMemory.insertMessage({ messageId, topicId: T, text, fromUser: true, timestamp: new Date(Date.UTC(2026, 8, 2, 10, minute)).toISOString(), sessionName: null, origin: 'imported', ...who });
      b.layers!.store.writeDerived(String(T), 'u-lasting', `m-${messageId}`, { lasting, quoteSha256: rowRefFor(messageId, text).sha256 }, meta);
    };
    restore(11, 9, 'Always water the lemon tree at dawn.', { telegramUserId: 42 });
    restore(12, 8, 'Never water the lemon tree.', { telegramUserId: 7 });
    restore(13, 7, 'Paint the lemon tree blue.', { telegramUserId: 42, forwarded: true });
    restore(14, 6, 'Sell the lemon tree.', {});
    restore(15, 5, 'Water it now.', { telegramUserId: 42 }, false);
    restore(16, 4, 'Always speak kindly to the lemon tree.', { telegramUserId: 42 });
    restore(17, 3, 'Always feed the lemon tree on Mondays.', { telegramUserId: 42 });
    // He takes #17 back later, and the real ledger writes it down: it binds no row to a restored message.
    b.topicMemory.insertMessage({ messageId: 20, topicId: T, text: 'No more feeding on Mondays.', fromUser: true, telegramUserId: 42, timestamp: new Date(Date.UTC(2026, 10, 10, 10, 5)).toISOString(), sessionName: null });
    uc.refresh(T);
    const intent = new TopicIntentStore(b.stateDir);
    const ev = (ref: string, kind: EvidenceKind, messageId: number, at: number) => intent.appendEvidence(T, ref, buildEvent(ref, kind, String(messageId), { at: new Date(at).toISOString() }), { kind: 'decision', text: ref, arcId: `arc-${T}` });
    ev('ref-speak', 'extract-user', 16, Date.UTC(2026, 8, 2, 10, 4));
    ev('ref-feed', 'extract-user', 17, Date.UTC(2026, 8, 2, 10, 3));
    ev('ref-feed', 'contradiction', 20, Date.UTC(2026, 10, 10, 10, 5));
    new AnchorLedger({ store: b.layers!.store, intent, pending: new PendingConfirmationManager(intent), rows: b.topicMemory, machine: 'm_it' }).reconcile(T);
    expect(b.layers!.store.read(String(T), 'ledger-entry', ledgerKeyFor('decision', 'ref-feed'))).toMatchObject({ status: 'withdrawn', rows: [] });
    expect(b.layers!.standingPacket()!.stageNow(String(T)).ok).toBe(true);
    const read = (f: string) => fs.readFileSync(path.join(standingPacketDir(b.stateDir), `${T}${f}`), 'utf-8');
    expect(read('.lasting.md').split('\n').filter((l) => l.startsWith('- #'))).toEqual([
      '- #11 2026-09-02 (restored from an older record): Always water the lemon tree at dawn.',
      '- #16 2026-09-02 (restored from an older record): Always speak kindly to the lemon tree.',
    ]);
    expect(read('.md')).not.toContain('lemon tree');
    // Restored is not a fresh instruction: label and authority stay as they were.
    expect(b.layers!.store.read(String(T), 'u', 'm-11')!.data).toMatchObject({ label: 'recovered', authority: 'none' });
  });

  describe('a machine that takes a conversation over has its messages, but has read none of them in', () => {
    const N = 650;
    async function takenOver(now?: () => number) {
      const b = await boot({ layers: true });
      const uc = new UserCorpus({ store: b.layers!.store, rows: b.topicMemory, isOperator: ({ senderKey }) => senderKey === 'telegram:42', machine: 'm_it', now });
      b.layers!.attachUserCorpus(uc);
      for (let i = 1; i <= N; i++) {
        const text = `Rule ${i}: water tree number ${i} at dawn.`;
        b.topicMemory.insertMessage({ messageId: 100 + i, topicId: T, text, fromUser: true, telegramUserId: 42, timestamp: new Date(Date.UTC(2026, 8, 2, 10, i)).toISOString(), sessionName: null, origin: 'imported' });
        // Marked on the other machine, and copied here.
        if ([1, 300, N].includes(i)) b.layers!.store.writeDerived(String(T), 'u-lasting', `m-${100 + i}`, { lasting: true, quoteSha256: rowRefFor(100 + i, text).sha256 }, meta);
      }
      const build = () => {
        expect(b.layers!.standingPacket()!.stageNow(String(T)).ok).toBe(true);
        const read = (f: string) => fs.readFileSync(path.join(standingPacketDir(b.stateDir), `${T}${f}`), 'utf-8');
        return { rules: [...read('.lasting.md').matchAll(/: Rule (\d+):/g)].map((m) => Number(m[1])), missing: Number(/^(\d+) older message\(s\) of this conversation are not read in yet/m.exec(read('.md'))?.[1] ?? 0) };
      };
      return { build };
    }

    it('the first packet already has all his lasting messages, the newest as well', async () => {
      // The clock stands still: what is read is the question here. The next case is about the time limit.
      const { build } = await takenOver(() => Date.UTC(2026, 10, 10));
      expect(build()).toEqual({ rules: [N, 300, 1], missing: 0 });
    });

    it('cut short by its time it has the newest and says how many are missing; the next packet reads on', async () => {
      // Every look at the clock is later than the limit allows: one page and the newest page, no more.
      let at = Date.UTC(2026, 10, 10);
      const { build } = await takenOver(() => (at += 5_000));
      expect(build()).toEqual({ rules: [N, 1], missing: N + 2 - 2 * 200 });
      expect(build()).toEqual({ rules: [N, 300, 1], missing: N + 2 - 3 * 200 });
      build();
      expect(build()).toEqual({ rules: [N, 300, 1], missing: 0 });
    });
  });

  it('layers off: 503', async () => {
    const b = await boot({ layers: false });
    const res = await auth(request(b.server.getApp()).get(`/topic/${T}/standing-packet`));
    expect(res.status).toBe(503);
    expect(res.body.enableWith).toBe('contextBudget.enabled');
  });
});
