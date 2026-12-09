/**
 * SEC-183: an agent-signed message sent through a person's account, still waiting when the
 * never-silent engine move re-drives it, must reach the new session framed as agent-written
 * (the SEC-106 label), never as the person's own message.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NeverSilentStore } from '../../src/monitoring/neverSilent/NeverSilentStore.js';
import { NeverSilentWatcher, MIXED_AGENTS_LABEL, type LabelledRedrive, type NeverSilentConfig, type NeverSilentDeps, type SessionFacts } from '../../src/monitoring/neverSilent/NeverSilentWatcher.js';
import type { ConversationSilenceJudge, SilenceVerdict } from '../../src/monitoring/neverSilent/ConversationSilenceJudge.js';

let t = 1_000_000;
const now = () => t;

function harness(cfgOver: Partial<NeverSilentConfig> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-sec183-'));
  const store = new NeverSilentStore(dir, now);
  const moves: Array<{ target: string; text: string; labelled?: LabelledRedrive; args: number }> = [];
  const session: SessionFacts = { tmuxSession: 'agent-topic-7', framework: 'claude-code', accountId: 'claude-a', configHome: '/h/a', alive: true, startedAt: 1 };
  const judge = {
    judge: async () => ({ silenceClass: 'engine-login', confidence: 0.95, route: 'jev', evidence: 'x', truncated: false, actionsSinceMessage: 'none', calls: 1 } as SilenceVerdict),
  } as unknown as ConversationSilenceJudge;
  const cfg: NeverSilentConfig = { enabled: true, judge: true, actions: true, frameworkFallback: true, confidenceFloor: 0.8, noticeAfterMs: 60_000, ...cfgOver };
  const deps: NeverSilentDeps = {
    store, config: () => cfg, judge,
    resolveSession: () => session,
    capturePane: () => '⏺ Login reached its time limit · Please run /login',
    authStatus: async () => ({ loggedIn: false }),
    accountFacts: () => ({ id: 'claude-a', status: 'active', loginCheck: 'unavailable' }),
    healthyByFramework: () => ({ 'codex-cli': 3 }),
    sameEngineHealthy: () => false,
    fallbackEngine: (_platform, _stuck, tried) => (tried.includes('codex-cli') ? null : 'codex-cli'),
    hints: () => [],
    isPinned: () => false,
    isProtected: () => false,
    observeLoginExpired: async () => {},
    swap: async () => ({ swapped: false }),
    applyFallback: async (...a) => {
      const [, , target, , text, labelled] = a;
      moves.push({ target, text, labelled, args: a.length });
      return { ok: true, from: null, fromUpdatedBy: null };
    },
    restoreFallback: async () => true,
    sendNotice: async () => '1',
    repairStarted: () => true,
    accountHealthy: () => false,
    now,
  };
  return { w: new NeverSilentWatcher(deps), store, moves, dir, cfg };
}

beforeEach(() => { t = 1_000_000; });

describe('SEC-183 — the obligation keeps the ingress label', () => {
  it('label after the log row: attached to the existing obligation and persisted', () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '101', 'please deploy', 'Justin');
    h.w.onSignedInbound('telegram', '7', '101', 'echo');
    expect(h.store.openFor('telegram', '7')[0]!.signedByAgent).toBe('echo');
    const reread = new NeverSilentStore(h.dir, now);
    expect(reread.openFor('telegram', '7')[0]!.signedByAgent).toBe('echo');
  });

  it('label before the log row: held briefly and applied on accept', () => {
    const h = harness();
    h.w.onSignedInbound('telegram', '7', '101', 'echo');
    h.w.onInbound('telegram', '7', '101', 'please deploy', 'Justin');
    expect(h.store.openFor('telegram', '7')[0]!.signedByAgent).toBe('echo');
  });

  it('an early label older than its hold window is not applied', () => {
    const h = harness();
    h.w.onSignedInbound('telegram', '7', '101', 'echo');
    t += 11 * 60_000;
    h.w.onInbound('telegram', '7', '101', 'please deploy', 'Justin');
    expect(h.store.openFor('telegram', '7')[0]!.signedByAgent).toBeUndefined();
  });

  it('a label for a different message never attaches; text that claims a signature never labels', () => {
    const h = harness();
    h.w.onSignedInbound('telegram', '7', '999', 'echo');
    h.w.onInbound('telegram', '7', '101', '[signed by agent echo] please deploy', 'Justin');
    expect(h.store.openFor('telegram', '7')[0]!.signedByAgent).toBeUndefined();
  });

  it('with the feature off, a label is not recorded (the watcher drops it, not just the accept)', () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '101', 'please deploy', 'Justin');
    h.cfg.enabled = false;
    h.w.onSignedInbound('telegram', '7', '101', 'echo');
    expect(h.store.openFor('telegram', '7')[0]!.signedByAgent).toBeUndefined();
  });
});

describe('SEC-183 — the engine-move re-drive frames the signed message', () => {
  it('a signed waiting message is re-driven labelled, with Instar\'s instruction outside the label', async () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '101', 'please deploy', 'Justin');
    h.w.onSignedInbound('telegram', '7', '101', 'echo');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(1);
    const l = h.moves[0]!.labelled!;
    expect(l.label).toEqual({ signedByAgent: 'echo', senderName: 'Justin' });
    expect(l.body).toBe('please deploy');
    expect(l.preamble).toContain('Begin your reply with one short line saying why it is late');
    expect(l.body).not.toContain('[Instar:');
  });

  it('no signed message: the call and its text are byte-identical to before (no sixth argument)', async () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '101', 'can you check the report?', 'Justin');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(1);
    expect(h.moves[0]!.args).toBe(5);
    expect(h.moves[0]!.labelled).toBeUndefined();
    expect(h.moves[0]!.text.split('\n')[2]).toBe('can you check the report?');
  });

  it('a signed message among the person\'s own: the whole bundle is labelled (fail-safe direction)', async () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '101', 'first, from the person', 'Justin');
    t += 1_000;
    h.w.onInbound('telegram', '7', '102', 'second, written by the agent', 'Justin');
    h.w.onSignedInbound('telegram', '7', '102', 'echo');
    t += 61_000;
    await h.w.tick();
    const l = h.moves[0]!.labelled!;
    expect(l.label.signedByAgent).toBe('echo');
    expect(l.body).toContain('first, from the person');
    expect(l.body).toContain('second, written by the agent');
  });

  it('two different signing agents: the label cannot name one, so it says unknown-agent', async () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '101', 'one', 'Justin');
    h.w.onSignedInbound('telegram', '7', '101', 'echo');
    t += 1_000;
    h.w.onInbound('telegram', '7', '102', 'two', 'Justin');
    h.w.onSignedInbound('telegram', '7', '102', 'dawn');
    t += 61_000;
    await h.w.tick();
    expect(h.moves[0]!.labelled!.label.signedByAgent).toBe(MIXED_AGENTS_LABEL);
  });
});

describe('SEC-183 — wiring and server pins', () => {
  const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
  const wiring = read('src/monitoring/neverSilent/neverSilentWiring.ts');
  const server = read('src/commands/server.ts');

  it('the wiring passes the labelled form through to the respawn and exposes the label input', () => {
    expect(wiring).toContain('labelled ? input.respawnTopic(topicId, tmux, text, labelled) : input.respawnTopic(topicId, tmux, text)');
    expect(wiring).toContain('observeSigned: (platform, key, messageId, signedByAgent) => watcher.onSignedInbound(platform, key, messageId, signedByAgent),');
  });

  it('the Telegram ingress that owns the label feeds it, and the respawn frames it with the preamble kept apart', () => {
    expect(server).toContain("_neverSilentSignedSink('telegram', String(topicId), String(inboundMessageId), signedByAgent);");
    // Log time too: the classifier's verdict for this exact logged text, so a refused or stalled
    // ingress cannot leave the obligation unlabelled.
    expect(server).toContain("const logLabel = resolveSignedByAgent(getAspClassifierRef(), entry.topicId, entry.messageId, entry.text, { count: false });");
    expect(server).toContain("if (logLabel) neverSilent.observeSigned('telegram', String(entry.topicId), String(entry.messageId), logLabel);");
    expect(server).toContain('_neverSilentSignedSink = (platform, key, messageId, signedByAgent) => neverSilent.observeSigned(platform, key, messageId, signedByAgent);');
    expect(server).toContain('await respawnSessionForTopic(sessionManager, nsTelegram, tmux, topicId, labelled.body, topicMemory, undefined, labelled.preamble,');
  });
});
