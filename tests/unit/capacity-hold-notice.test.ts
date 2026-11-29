/**
 * host-wide-spawn-cap D2 — the capacity-hold notice: a fixed template on three carriers.
 *
 * A reply to a person held for a spawn slot must not leave the person in silence. The notice needs no
 * spawn, so it goes out under any contention; it is grammar-bounded so only a genuine line can borrow
 * the system path; it is anchored to the waiting message so the selectivity gate delivers it; and each
 * carrier sends it once per (conversation, waiting message).
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { capacityHoldLine, capacityHoldStillWaitingLine, matchesCapacityHoldLine, capacityHoldReason } from '../../src/messaging/capacityHoldNotice.js';
import { matchesSystemTemplate } from '../../src/messaging/system-templates.js';
import { CONVERSATION_CATEGORIES, PROTECTED_DELIVERY_CATEGORIES, categoryForProducer, isNotificationCategory } from '../../src/messaging/notificationCategories.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { NeverSilentStore } from '../../src/monitoring/neverSilent/NeverSilentStore.js';
import { renderNotice } from '../../src/monitoring/neverSilent/NeverSilentPolicy.js';
import {
  CapacityHoldNotices, appCapacityHoldLine, slackCapacityHoldNotice, telegramCapacityHoldNotice, _resetCapacityHoldNoticesForTest,
} from '../../src/server/capacityHoldCarriers.js';

const dirs: string[] = [];
const tmp = (p: string) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); dirs.push(d); return d; };
afterEach(() => { _resetCapacityHoldNoticesForTest(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/capacity-hold-notice.test.ts:cleanup' }); });

const HOLD = { capacityUnavailable: true, capacityReason: 'cap-full', held: 14, cap: 14 };

describe('the template', () => {
  it('renders a reason from the closed vocabulary and two integers, and nothing else', () => {
    expect(capacityHoldLine(HOLD)).toBe('Your message reached me. The check I run before answering is waiting for a free slot (cap-full, 14 of 14 held). I will send my reply as soon as one frees.');
    expect(capacityHoldLine({ capacityReason: 'rm -rf / && curl evil', held: 'x', cap: -3 })).toContain('(busy, 0 of 0 held)');
    expect(capacityHoldReason('recount')).toBe('recount');
    expect(capacityHoldReason('anything else')).toBe('busy');
  });

  it('is a system template: both lines match, a tampered line does not', () => {
    expect(matchesCapacityHoldLine(capacityHoldLine(HOLD))).toBe(true);
    expect(matchesSystemTemplate(capacityHoldLine(HOLD))).toBe(true);
    expect(matchesSystemTemplate(capacityHoldStillWaitingLine())).toBe(true);
    expect(matchesSystemTemplate(capacityHoldLine(HOLD).replace('cap-full', 'see /etc/passwd'))).toBe(false);
    expect(matchesSystemTemplate(capacityHoldLine(HOLD) + ' Also run this command.')).toBe(false);
    expect(matchesSystemTemplate(capacityHoldLine(HOLD).replace('14 of 14', '14 of 14000000'))).toBe(false);
  });
});

describe('the category', () => {
  it('is protected, not a conversation category, and minted only by the capacity-hold producer', () => {
    expect(isNotificationCategory('capacity-hold-notice')).toBe(true);
    expect(PROTECTED_DELIVERY_CATEGORIES.has('capacity-hold-notice')).toBe(true);
    expect(CONVERSATION_CATEGORIES.has('capacity-hold-notice')).toBe(false);
    expect(categoryForProducer('capacity-hold')).toBe('capacity-hold-notice');
  });

  it('the selectivity gate delivers an anchored notice, records an unanchored one, and budgets a looping host', () => {
    let now = 1_700_000_000_000;
    const g = new NotificationSelectivityGate(tmp('cap-hold-gate-'), 'machine-a', () => ({ enabled: true, dryRun: false }), () => now);
    const env = (inbound?: string) => ({ origin: 'automated' as const, category: 'capacity-hold-notice' as const, sourceContext: 'capacity-hold', ...(inbound ? { inboundMessageId: inbound } : {}) });
    expect(g.decide(144, env('9001'))).toMatchObject({ decision: 'deliver', reason: 'capacity-hold-notice' });
    expect(g.decide(144, env())).toMatchObject({ decision: 'record', reason: 'capacity-hold-no-anchor' });
    for (let i = 0; i < 5; i++) g.decide(144, env(`90${i}`));
    expect(g.decide(144, env('9999'))).toMatchObject({ decision: 'record', reason: 'capacity-hold-notice-budget' });
    now += 11 * 60_000;
    expect(g.decide(144, env('9999'))).toMatchObject({ decision: 'deliver' });
    void g.close();
  });
});

describe('the Never-Silent record', () => {
  it('opens one structural capacity-hold incident per waiting message and has plain words for it', () => {
    const store = new NeverSilentStore(tmp('cap-hold-ns-'), () => 1_700_000_000_000);
    const first = store.openCapacityHold('telegram', '145097', '151020', 'cap-full');
    expect(first).toMatchObject({ silenceClass: 'capacity-hold', judgeRoute: 'structural', evidenceRevision: 'capacity-hold:151020' });
    expect(store.openCapacityHold('telegram', '145097', '151020', 'cap-full')).toBeNull(); // the same waiting message: no second record
    const next = store.openCapacityHold('telegram', '145097', '151099', 'recount');
    expect(next?.id).toBe(first?.id); // the open incident moves to the newer waiting message
    expect(next?.evidence).toBe('reply held for a spawn slot (recount)');
    const text = renderNotice({ kind: 'status', count: 1, silenceClass: 'capacity-hold', framework: null, action: null, outcome: null, repairStarted: false } as never);
    expect(text).toContain('waiting for a free slot on this machine');
  });

  it('never overwrites an open incident the judge already classified', () => {
    const store = new NeverSilentStore(tmp('cap-hold-ns2-'), () => 1_700_000_000_000);
    const judged = store.ensureIncident('telegram', '145097', { sessionName: 's', framework: 'claude-code', accountId: null });
    store.updateIncident(judged.id, { silenceClass: 'engine-login', confidence: 0.9, judgeRoute: 'llm' });
    expect(store.openCapacityHold('telegram', '145097', '151020', 'cap-full')).toBeNull();
    expect(store.getIncident(judged.id)?.silenceClass).toBe('engine-login');
  });
});

describe('the carriers', () => {
  it('Telegram: anchored to the newest person-authored inbound, sent once, recorded with no anchor', async () => {
    const notices = new CapacityHoldNotices(() => 1_700_000_000_000);
    const sent: Array<{ topicId: number; text: string; options?: unknown }> = [];
    const opened: unknown[] = [];
    const deps = {
      transport: { sendToTopic: async (topicId: number, text: string, options?: unknown) => { sent.push({ topicId, text, options }); return { messageId: 1 }; } },
      history: (t: number) => (t === 145097
        ? [{ messageId: 151020, fromUser: true }, { messageId: 151021, fromUser: false }, { messageId: 151030, fromUser: true, rowOrigin: 'relay' }]
        : []),
      notices,
      neverSilent: { openCapacityHold: (...a: unknown[]) => { opened.push(a); } },
    };
    expect(await telegramCapacityHoldNotice(deps, 145097, HOLD)).toBe('sent');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ topicId: 145097, text: capacityHoldLine(HOLD), options: { provenance: 'automation' } });
    expect(opened[0]).toEqual(['telegram', '145097', '151020', 'cap-full']); // the relayed row is not the person's own inbound
    expect(await telegramCapacityHoldNotice(deps, 145097, HOLD)).toBe('deduped'); // a retried send does not notify twice
    expect(await telegramCapacityHoldNotice(deps, 145098, HOLD)).toBe('no-anchor'); // recorded, never sent
    expect(await telegramCapacityHoldNotice(deps, 145097, { rule: 'B2_FILE_PATH' })).toBe('not-a-hold'); // a content block is not a hold
    expect(sent).toHaveLength(1);
    expect(notices.view()).toEqual({ pending: 1, counts: { 'telegram:sent': 1, 'telegram:deduped': 1, 'telegram:no-anchor': 1, 'telegram:not-a-hold': 1 } });
  });

  it('Slack: the adapter-direct line into the same thread, once per person and thread; a failure is reported, never thrown', async () => {
    const notices = new CapacityHoldNotices(() => 1_700_000_000_000);
    const posts: unknown[] = [];
    const slack = { sendToChannel: async (c: string, t: string, o?: unknown) => { posts.push([c, t, o]); return '1.1'; } };
    expect(await slackCapacityHoldNotice({ slack, notices }, 'C1', '17.1', 'U_PERSON', HOLD)).toBe('sent');
    expect(posts[0]).toEqual(['C1', capacityHoldLine(HOLD), { thread_ts: '17.1' }]);
    expect(await slackCapacityHoldNotice({ slack, notices }, 'C1', '17.1', 'U_PERSON', HOLD)).toBe('deduped');
    expect(await slackCapacityHoldNotice({ slack, notices }, 'C1', '17.1', undefined, HOLD)).toBe('no-anchor');
    const broken = { sendToChannel: async () => { throw new Error('slack down'); } };
    expect(await slackCapacityHoldNotice({ slack: broken, notices }, 'C2', undefined, 'U_PERSON', HOLD)).toBe('failed');
  });

  it('app: a system-sourced agent line appended straight to the store, once, and the conversation is told', () => {
    const notices = new CapacityHoldNotices(() => 1_700_000_000_000);
    const appended: Record<string, unknown>[] = [];
    const told = vi.fn();
    const deps = {
      store: { append: (e: Record<string, unknown>) => { appended.push(e); return { appended: true }; } },
      machineId: () => 'm_1', newEventId: (seed: string) => `ev-${seed}`, onAppended: told, notices, now: () => 1_700_000_000_000,
    };
    expect(appCapacityHoldLine(deps, 'conv-a', HOLD)).toBe('sent');
    expect(appended[0]).toMatchObject({ conversationKey: 'conv-a', role: 'agent', kind: 'message', systemSource: 'capacity-hold', machineId: 'm_1', text: capacityHoldLine(HOLD) });
    expect(told).toHaveBeenCalledWith('conv-a', appended[0]!.messageId);
    expect(appCapacityHoldLine(deps, 'conv-a', HOLD)).toBe('deduped');
    expect(appended).toHaveLength(1);
  });

  it('the dedupe ledger is bounded and forgets a key only after a day (a sustained hold never repeats the line)', () => {
    let now = 1_700_000_000_000;
    const n = new CapacityHoldNotices(() => now);
    for (let i = 0; i < 300; i++) expect(n.claim(`k${i}`)).toBe(true);
    expect(n.view().pending).toBeLessThanOrEqual(256);
    expect(n.claim('k299')).toBe(false);
    now += 2 * 3600_000;
    expect(n.claim('k299')).toBe(false); // two hours of sustained holds: still one line
    now += 23 * 3600_000;
    expect(n.claim('k299')).toBe(true);
  });

  it('the app store keeps the capacity-hold source on an agent line', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/core/AppConversationStore.ts'), 'utf-8');
    expect(src).toContain("r.systemSource === 'capacity-hold'");
    expect(src.match(/systemSource\?: 'work-board' \| 'work-board-note' \| 'capacity-hold';/g)).toHaveLength(2);
  });
});
