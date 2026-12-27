/**
 * NOTIFICATION-FLOOD BURST INVARIANT — the fundamental "features can't ship
 * a topic flood" test (docs/STANDARDS-REGISTRY.md "Bounded Notification
 * Surface").
 *
 * Born from the THIRD topic-spam incident (2026-06-05): a boot-time detector
 * mass-flagged 110 false positives, each with a UNIQUE sourceContext — which
 * dodged the per-source budget the 2026-05-28 lockdown added. Only the
 * global ceiling caught it, after 8 individual topics leaked.
 *
 * This test pins the invariant at the real pipeline with PRODUCTION-DEFAULT
 * budgets (not test-tuned ones): no matter how many notifications a feature
 * fires in a burst, and no matter how it varies its labels, the number of
 * forum topics actually created stays under a small constant. It applies to
 * every CURRENT and FUTURE caller automatically because it exercises the
 * chokepoints themselves:
 *
 *   Layer 1 — AttentionTopicGuard at createAttentionItem (the shaper).
 *   Layer 2 — topicCreationBudget INSIDE createForumTopic (the backstop —
 *             covers callers that never go through the attention path).
 *
 * If you arrived here because this test failed your build: your feature is
 * creating topics at volume. Aggregate your notifications (one summary item,
 * not one per element) — see AgentWorktreeDetector.runDetection for the
 * canonical pattern. Raising the budgets is almost never the right fix.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { TopicFloodBudgetError, DEFAULT_ATTENTION_TOPIC_GUARD } from '../../src/messaging/AttentionTopicGuard.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { formatDigest } from '../../src/monitoring/GrowthDigestPublisher.js';
import type { GrowthDigest, GrowthFinding } from '../../src/monitoring/GrowthMilestoneAnalyst.js';

interface Recorder {
  forumTopicsCreated: number;
  topicTitles: string[];
}

function installApiStub(adapter: TelegramAdapter): Recorder {
  const rec: Recorder = { forumTopicsCreated: 0, topicTitles: [] };
  let threadSeq = 5000;
  vi.spyOn(adapter as unknown as { apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> }, 'apiCall')
    .mockImplementation(async (method: string, params: Record<string, unknown>) => {
      if (method === 'createForumTopic') {
        rec.forumTopicsCreated++;
        rec.topicTitles.push(String(params.name ?? ''));
        return { message_thread_id: ++threadSeq, name: params.name };
      }
      if (method === 'sendMessage') {
        return { message_id: threadSeq * 10 + rec.forumTopicsCreated };
      }
      return { ok: true };
    });
  return rec;
}

describe('Notification-flood burst invariant (production-default budgets)', () => {
  let adapter: TelegramAdapter;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-burst-invariant-'));
    // DELIBERATELY no guard config — this test pins the SHIPPED defaults.
    adapter = new TelegramAdapter(
      { token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100 },
      tmpDir,
    );
  });

  afterEach(async () => {
    await adapter.stop();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'burst-invariant cleanup' });
  });

  // Every item rewrites the whole attention file, so the cost grows with the square of the burst.
  // The fix-born cases keep the 1,000 of the standard; the others use fewer, far above every topic bound (1 to 12).
  it('SHIPPED DEFAULT (single-topic routing): 1,000 attention items of every priority create ≤ 1 topic — the hub', async () => {
    const rec = installApiStub(adapter);

    const priorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
    const N = 1000;
    for (let i = 0; i < N; i++) {
      await adapter.createAttentionItem({
        id: `hub-burst-${i}`,
        title: `synthetic notice ${i}`,
        summary: `burst item ${i}`,
        category: 'hub-burst-test',
        priority: priorities[i % priorities.length],
        // Unique source per item — the 2026-06-05 dodge — which under
        // single-topic routing doesn't even matter: NOTHING spawns a topic.
        sourceContext: `/some/unique/path/${i}`,
      });
    }

    // The 2026-07-09 directive bound: at most ONE topic total (the self-healed
    // "🔔 Attention" hub — zero when a boot hub id is injected), regardless of
    // volume, labels, or priority.
    expect(rec.forumTopicsCreated).toBeLessThanOrEqual(1);
    expect(rec.topicTitles.every((t) => t.includes('Attention'))).toBe(true);
    // No item dropped: every one of the 1,000 is in the attention store.
    expect(adapter.getAttentionItems().filter((a) => a.category === 'hub-burst-test').length).toBe(N);
  });

  it('LEGACY per-item mode: 1,000 LOW attention items with UNIQUE sourceContexts (the 2026-06-05 dodge) create ≤ global-budget + 1 topics', async () => {
    await adapter.stop();
    adapter = new TelegramAdapter(
      {
        token: 'test-token-123',
        chatId: '-100123456',
        pollIntervalMs: 100,
        // The legacy opt-out — this test pins the guard invariants that still
        // protect agents that deliberately restore per-item topics.
        attentionRouting: { mode: 'per-item' },
      },
      tmpDir,
    );
    const rec = installApiStub(adapter);

    const N = 1000;
    for (let i = 0; i < N; i++) {
      await adapter.createAttentionItem({
        id: `burst-${i}`,
        title: `synthetic notice ${i}`,
        summary: `burst item ${i}`,
        category: 'burst-test',
        priority: 'LOW',
        // Every item its own "source" — exactly how the worktree detector
        // dodged the per-source budget in the live incident.
        sourceContext: `/some/unique/path/${i}`,
      });
    }

    // The hard bound: the attention guard's GLOBAL ceiling worth of
    // individual topics, plus exactly ONE coalesced notice topic. With
    // shipped defaults that is 8 + 1 = 9 — never 1,000.
    const bound = DEFAULT_ATTENTION_TOPIC_GUARD.maxTopicsGlobal + 1;
    expect(rec.forumTopicsCreated).toBeLessThanOrEqual(bound);
    expect(rec.topicTitles.filter((t) => t.includes('coalesced')).length).toBe(1);

    // No item dropped: every one of the 1,000 is in the attention store.
    expect(adapter.getAttentionItems().filter((a) => a.category === 'burst-test').length).toBe(N);
  });

  it('BACKSTOP: with the attention guard disabled, the createForumTopic budget still bounds the flood', async () => {
    await adapter.stop();
    adapter = new TelegramAdapter(
      {
        token: 'test-token-123',
        chatId: '-100123456',
        pollIntervalMs: 100,
        // A mis-config (or a future feature bypassing the attention path
        // entirely). The chokepoint budget is the layer that must hold.
        attentionRouting: { mode: 'per-item' },
        attentionTopicGuard: { enabled: false },
      },
      tmpDir,
    );
    const rec = installApiStub(adapter);

    const N = 150;
    for (let i = 0; i < N; i++) {
      await adapter.createAttentionItem({
        id: `nofence-${i}`,
        title: `unfenced notice ${i}`,
        summary: `s`,
        category: 'burst-test',
        priority: 'LOW',
        sourceContext: `/unique/${i}`,
      });
    }

    // All attention-item topics share the 'attention-item' budget label —
    // shipped default 8 per label. No coalesce path here (guard disabled),
    // so the budget refuses the rest; items are still stored, topic-less.
    expect(rec.forumTopicsCreated).toBeLessThanOrEqual(12); // ≤ global ceiling
    expect(adapter.getAttentionItems().filter((a) => a.category === 'burst-test').length).toBe(N);
  });

  it('BACKSTOP: 1,000 raw createForumTopic calls from a hypothetical future feature are bounded and fail loudly', async () => {
    const rec = installApiStub(adapter);

    let refused = 0;
    for (let i = 0; i < 1000; i++) {
      try {
        // No origin declared — the default ('auto') must be the budgeted one,
        // so a feature that never heard of the budget is still bounded.
        await adapter.createForumTopic(`runaway feature topic ${i}`);
      } catch (err) {
        expect(err).toBeInstanceOf(TopicFloodBudgetError);
        refused++;
      }
    }

    expect(rec.forumTopicsCreated).toBeLessThanOrEqual(8); // per-label default
    expect(refused).toBeGreaterThanOrEqual(992);
  });

  it('label variation does NOT dodge the backstop (global ceiling)', async () => {
    const rec = installApiStub(adapter);

    let refused = 0;
    for (let i = 0; i < 200; i++) {
      try {
        // Unique label per call — the per-label budget never trips, the
        // global ceiling must.
        await adapter.createForumTopic(`varied ${i}`, undefined, { label: `feature-${i}` });
      } catch (err) {
        expect(err).toBeInstanceOf(TopicFloodBudgetError);
        refused++;
      }
    }

    expect(rec.forumTopicsCreated).toBeLessThanOrEqual(12); // global default
    expect(refused).toBeGreaterThanOrEqual(188);
  });

  it('user-initiated topics and BOUNDED create-once system topics are exempt; a bare origin:system is NOT (2026-07-04 conservatism pass)', async () => {
    const rec = installApiStub(adapter);

    // (a) Humans explicitly asking for a topic are always honored.
    for (let i = 0; i < 30; i++) {
      await adapter.createForumTopic(`user topic ${i}`, undefined, { origin: 'user' });
    }
    // (b) A create-once-then-reuse system topic that declares itself bounded is
    //     exempt (Lifeline/Dashboard/Updates/Agent-Health/flood-notice pattern).
    for (let i = 0; i < 30; i++) {
      await adapter.createForumTopic(`bounded system topic ${i}`, undefined, { origin: 'system', bounded: true });
    }
    expect(rec.forumTopicsCreated).toBe(60); // none refused so far
  });

  it('CLOSED BYPASS: a bare origin:system flood can NO LONGER dodge the ceiling', async () => {
    const rec = installApiStub(adapter);

    // Pre-fix, `origin: 'system'` skipped the budget entirely — a per-item stream
    // (or any future mis-wired caller) could spawn unbounded topics by declaring
    // itself 'system'. That bypass is now closed: a bare 'system' (no bounded)
    // rides the same ceiling as 'auto'.
    let refused = 0;
    for (let i = 0; i < 200; i++) {
      try {
        await adapter.createForumTopic(`sys ${i}`, undefined, { origin: 'system', label: 'runaway-system' });
      } catch (err) {
        expect(err).toBeInstanceOf(TopicFloodBudgetError);
        refused++;
      }
    }
    expect(rec.forumTopicsCreated).toBeLessThanOrEqual(12); // global ceiling
    expect(refused).toBeGreaterThanOrEqual(188);
  });

  it('CRITICAL-FLOOD BOUND (legacy per-item mode): 1,000 distinct HIGH/URGENT attention items are bounded and never dropped', async () => {
    await adapter.stop();
    adapter = new TelegramAdapter(
      { token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100, attentionRouting: { mode: 'per-item' } },
      tmpDir,
    );
    const rec = installApiStub(adapter);

    const N = 1000;
    for (let i = 0; i < N; i++) {
      await adapter.createAttentionItem({
        id: `crit-${i}`,
        title: `critical notice ${i}`,
        summary: `s${i}`,
        category: 'crit-burst',
        priority: i % 2 === 0 ? 'HIGH' : 'URGENT',
        // Unique source per item — the exact "mark everything HIGH with a novel
        // title" shape that used to spawn unbounded topics via origin:'system'.
        sourceContext: `/crit/${i}`,
      });
    }

    // The critical stream is now bounded by the ceiling (its own label budget +
    // the shared global cap) — never 1,000 topics.
    expect(rec.forumTopicsCreated).toBeLessThanOrEqual(DEFAULT_ATTENTION_TOPIC_GUARD.maxTopicsGlobal + 4);
    // No item dropped: every critical item is still in the attention store.
    expect(adapter.getAttentionItems().filter((a) => a.category === 'crit-burst').length).toBe(N);
    // The overflow was coalesced, not swallowed: at least some carry coalesced.
    expect(adapter.getAttentionItems().filter((a) => a.category === 'crit-burst' && a.coalesced === true).length)
      .toBeGreaterThan(0);
  });

  it('LEGACY per-item mode: HIGH/URGENT attention items get their own topic even mid-flood (critical never coalesced, never budget-refused)', async () => {
    await adapter.stop();
    adapter = new TelegramAdapter(
      { token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100, attentionRouting: { mode: 'per-item' } },
      tmpDir,
    );
    const rec = installApiStub(adapter);

    // Saturate both layers with LOW noise.
    for (let i = 0; i < 50; i++) {
      await adapter.createAttentionItem({
        id: `noise-${i}`, title: `noise ${i}`, summary: 's',
        category: 'burst-test', priority: 'LOW', sourceContext: `/n/${i}`,
      });
    }
    const before = rec.forumTopicsCreated;

    const urgent = await adapter.createAttentionItem({
      id: 'the-real-emergency',
      title: 'disk is on fire',
      summary: 'act now',
      category: 'burst-test',
      priority: 'URGENT',
      sourceContext: '/n/0',
    });

    expect(rec.forumTopicsCreated).toBe(before + 1); // its own topic, no refusal
    expect(urgent.topicId).toBeDefined();
    expect(urgent.coalesced).not.toBe(true);
  });
});

// ── Growth digest — aggregation invariant ─────────────────────────────────────
//
// The GrowthDigestPublisher is exactly the "feature that notifies per-element over
// a collection" the Bounded Notification Surface standard targets. It MUST
// aggregate: ONE message for a 500-finding burst, never one-per-finding (and it
// has no per-element topic path at all — it sends ONE message into the existing
// Updates topic). This pins the render-level invariant that protects the bound.

describe('Growth digest aggregation invariant (500 findings → one bounded message)', () => {
  function finding(rule: GrowthFinding['rule'], priority: GrowthFinding['priority'], i: number): GrowthFinding {
    return { rule, priority, subjectId: `${rule}-${i}`, title: `${rule} item ${i}`, detail: 'No movement.', suggestedAction: 'review' };
  }
  function burstDigest(): GrowthDigest {
    const bulk = Array.from({ length: 500 }, (_, i) => finding('R3', 'low', i));
    const high = finding('R3', 'high', 9999);
    high.title = 'CRITICAL — decide now';
    return {
      generatedAt: '2026-06-08T11:00:00.000Z',
      calm: false,
      summary: 'Growth digest: 501 stalling.',
      findings: [...bulk, high],
      counts: { incubating: 0, promotionReady: 0, expiredUnproven: 0, stalling: 501, specPatterns: 0, correctionPatterns: 0, devGateDark: 0 },
    };
  }

  it('renders exactly ONE message, ≤4096 chars, with the high-priority finding never truncated', () => {
    const text = formatDigest(burstDigest());
    // ONE message (a single string — not an array/stream of per-finding messages).
    expect(typeof text).toBe('string');
    expect(text.length).toBeLessThanOrEqual(4096);
    // The bulk overflowed into a "+N more" summary line, never a wall of 500.
    expect(text).toContain('more (see full digest)');
    // The high-priority finding is rendered in full despite the burst.
    expect(text).toContain('CRITICAL — decide now');
  });
});

// ── Standard C — alerts-topic routing DEFAULT (three-standards-enforcement) ────
//
// Standard C makes hub-routing the RULE for a topic-less notice, not a lucky
// side-effect of the flood-guard. The burst tests above prove the flood BOUND;
// this table-driven contract test proves the ROUTING RULE at the adapter/funnel
// boundary — one extended burst test can miss direct adapter calls / legacy
// paths / future notice sources, so we assert the enumerated routing cases
// directly (spec §Standard C, round-5 external finding; amended 2026-07-09 —
// the single-alerts-topic directive retired the critical carve-out):
//   • topic-less non-critical housekeeping → the ONE hub topic (from the FIRST
//     item, never one-per-item)
//   • HIGH / URGENT → the SAME single "🔔 Attention" hub (2026-07-09: alerts
//     go to ONE dedicated topic, ALL priorities — the old per-item critical
//     carve-out survives only behind the `attentionRouting.mode: 'per-item'`
//     legacy opt-out)
//   • an existing-owning-topic send → that topic, minting NO new topic
//   • a misconfigured / unresolvable hub → a SAFE fallback (item still stored,
//     never a silent per-item new-topic mint)
// Ship criterion (no-miscite): hub routing is a delivery surface — it is NEVER
// cited as critical-alert reachability (that guarantee is the pooled attention
// queue's read, and the deferred unified push stream's).
describe('Standard C — topic-less notice routing default (contract, adapter boundary)', () => {
  let adapter: TelegramAdapter;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-routing-contract-'));
    // Shipped defaults — the agent-health hub lane is on by default.
    adapter = new TelegramAdapter(
      { token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100 },
      tmpDir,
    );
  });

  afterEach(async () => {
    await adapter.stop();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'routing-contract cleanup' });
  });

  it('topic-less routine housekeeping burst stays in the record without Telegram egress', async () => {
    const rec = installApiStub(adapter);
    const N = 100;
    for (let i = 0; i < N; i++) {
      // A topic-less housekeeping notice: no owning conversation, opted into the
      // agent-health hub lane, each with a UNIQUE key (so none is dedup-suppressed).
      await adapter.createAttentionItem({
        id: `health-${i}`,
        title: `session ${i} looks quiet`,
        summary: 'routine self-health notice',
        category: 'agent-health',
        priority: 'LOW',
        lane: 'agent-health',
        sourceContext: `/health/unique/${i}`,
      });
    }
    // Routine self-health needs no operator action. Keep every record, but send nothing.
    expect(rec.forumTopicsCreated).toBe(0);
    expect(adapter.getAttentionItems().filter((a) => a.category === 'agent-health').length).toBe(N);
    // All routed items are marked coalesced (hub-routed, not per-item topics).
    expect(adapter.getAttentionItems().filter((a) => a.lane === 'agent-health').every((a) => a.coalesced === true)).toBe(true);
  });

  it('HIGH / URGENT topic-less notices route to the SAME single hub (2026-07-09: the critical carve-out is retired)', async () => {
    const rec = installApiStub(adapter);
    // The operator directive is absolute: alerts go into ONE dedicated topic —
    // ALL priorities. A critical item posts into the hub like everything else;
    // it never mints its own topic (per-item topics are the legacy opt-out).
    const hubIds = new Set<number | undefined>();
    for (const priority of ['HIGH', 'URGENT'] as const) {
      const item = await adapter.createAttentionItem({
        id: `crit-${priority}`,
        title: `critical ${priority}`,
        summary: 'act now',
        category: 'burst-test',
        priority,
        sourceContext: `/crit/${priority}`,
        needsUser: true, // a real "act now" item — passes the default hub filter
      });
      expect(item.coalesced).toBe(true);
      expect(item.topicId).toBeDefined();
      hubIds.add(item.topicId);
    }
    // Both criticals share the ONE hub — at most one topic ever created (the
    // self-healed hub; zero when a boot hub id is injected).
    expect(hubIds.size).toBe(1);
    expect(rec.forumTopicsCreated).toBeLessThanOrEqual(1);
    expect(rec.topicTitles.every((t) => t.includes('Attention'))).toBe(true);
  });

  it('a send to an EXISTING owning topic mints NO new topic', async () => {
    const rec = installApiStub(adapter);
    // A notice that already belongs to a conversation topic routes THERE — the
    // funnel never mints a fresh topic for an owned notice.
    await (adapter as unknown as { sendToTopic: (id: number, text: string) => Promise<unknown> })
      .sendToTopic(4242, 'a reply on an existing owning topic');
    expect(rec.forumTopicsCreated).toBe(0);
  });

  it('a misconfigured / unresolvable hub falls back SAFELY — item stored, no silent per-item topic mint', async () => {
    // Force hub-topic creation to fail: the lane catches it, the item is still
    // recorded, and NO per-item topic is minted (never a silent new-topic-per-notice).
    const rec: Recorder = { forumTopicsCreated: 0, topicTitles: [] };
    vi.spyOn(adapter as unknown as { apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> }, 'apiCall')
      .mockImplementation(async (method: string, params: Record<string, unknown>) => {
        if (method === 'createForumTopic') {
          throw new Error('simulated: hub topic unresolvable');
        }
        if (method === 'sendMessage') return { message_id: 1 };
        return { ok: true };
      });
    const item = await adapter.createAttentionItem({
      id: 'health-unresolvable',
      title: 'session looks quiet',
      summary: 'routine notice while hub is unresolvable',
      category: 'agent-health',
      priority: 'LOW',
      lane: 'agent-health',
      sourceContext: '/health/unresolvable',
    });
    // No topic minted (the create attempt threw), and the item is NOT lost.
    expect(rec.forumTopicsCreated).toBe(0);
    expect(adapter.getAttentionItems().some((a) => a.id === 'health-unresolvable')).toBe(true);
    expect(item.coalesced).toBe(true); // routed via the hub lane, not a per-item topic
  });

  it('the hub topic id is resolved from config/state, NEVER a baked-in universal constant', () => {
    // Standard C binding-semantics: the hub id (this agent: 7848) is an EXAMPLE,
    // per-agent value — a hard-coded universal constant would be wrong on every
    // other agent/machine (the hub is physical-credential-locality). Guard against
    // regressions that bake a literal id into the routing source.
    const src = fs.readFileSync(
      path.join(__dirname, '..', '..', 'src', 'messaging', 'TelegramAdapter.ts'),
      'utf8',
    );
    expect(src).not.toMatch(/\b7848\b/);
  });
});
