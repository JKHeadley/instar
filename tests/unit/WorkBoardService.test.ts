/**
 * Work Board service (docs/specs/work-board-asks.md §3–§5, Fixed limits): who may write what,
 * the owner-set limits, the credential check, the daily ceiling and the soft budget, stale-tap
 * refusals, restricting taps always accepted, and the index staying in step with replicated applies.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { feedbackLink, feedbackRepo, secondLink, report, standard } from '../fixtures/feedbackCardRepo.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, validateSettingsPatch, transcriptLineFor, lineIdFor, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, buildRecord, sha256Hex, type UnionEntry } from '../../src/core/WorkCardStore.js';

const OWNER: WorkPrincipal = { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true };
const MEMBER: WorkPrincipal = { kind: 'person', personKey: 'adriana', proof: 'presence', isOwner: false };
const AGENT: WorkPrincipal = { kind: 'agent' };

function makeService(over: Partial<{ maxAgentCardsPerDay: number; softOpenCards: number }> = {}) {
  const journal: UnionEntry[] = [];
  let clock = Date.parse('2026-11-12T20:00:00Z');
  let logical = 0;
  const settings = resolveWorkBoardSettings({ maxAgentCardsPerDay: over.maxAgentCardsPerDay ?? 200, softOpenCards: over.softOpenCards ?? 30 });
  const svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: clock, logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal,
    now: () => clock,
    settings: () => settings,
    ownerPersonKey: () => 'justin',
    detectCredential: (t) => (/sk-ant-[A-Za-z0-9]{10,}/.test(t) ? 'anthropic-api-key' : null),
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => (k === 'justin' ? 'Justin' : k),
  });
  return { svc, journal, advance: (ms: number) => { clock += ms; } };
}

const card = { title: 'Pick a venue', need: 'Choose one', doneWhen: [{ id: 'd1', text: 'Booked', certify: 'agent-may-certify' }], outward: false };

describe('Design feedback closure', () => {
  it('allows a second entry but preserves both links when a bound one is removed', () => {
    const { svc } = makeService();
    const made = svc.createCard(OWNER, { ...card, links: [feedbackLink] });
    if (!made.ok) throw new Error(made.error);
    const links = [feedbackLink, secondLink];
    expect(svc.edit(AGENT, made.cardId, { links }).ok).toBe(true);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-links-'));
    try {
      const repo = feedbackRepo(root);
      repo.publish(report('wc_aaaaaaaaaaaaaaaa'), standard, report(made.cardId));
      for (const keep of [[feedbackLink], []]) {
        expect(svc.edit(AGENT, made.cardId, { links: keep })).toMatchObject({
          error: 'design-feedback-required', detail: { message: expect.stringContaining('DF-8766') },
        });
        expect(svc.view(made.cardId)!.card.links).toEqual(links);
      }
    } finally {
      vi.unstubAllEnvs();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'design feedback fixture' });
    }
  }, 30_000);

  it('keeps the feedback link when an edit would remove the check and leaves unrelated cards alone', () => {
    const { svc } = makeService();
    const linked = svc.createCard(OWNER, { ...card, links: [feedbackLink] });
    const other = svc.createCard(OWNER, { ...card, title: 'Discuss DF-8765', links: [{ label: 'Notes', url: 'https://example.com' }] });
    if (!linked.ok || !other.ok) throw new Error('create');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-edit-'));
    try {
      const repo = feedbackRepo(root);
      repo.publish(report(linked.cardId));
      expect(svc.edit(AGENT, linked.cardId, { links: [] })).toMatchObject({ error: 'design-feedback-required' });
      repo.publish(report(other.cardId));
      expect(svc.edit(AGENT, linked.cardId, { links: [] }).ok).toBe(true);
    } finally {
      vi.unstubAllEnvs();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'design feedback fixture' });
    }
    expect(svc.addEvidence(AGENT, other.cardId, { itemId: 'd1', text: 'Checked.' }).ok).toBe(true);
    expect(svc.view(other.cardId)!.card.done).toBe(false);
    expect(svc.claimDone(AGENT, other.cardId).ok).toBe(true);
  }, 60_000);

  it('leaves closure to the request gate when another promise is outstanding', () => {
    const { svc } = makeService();
    const made = svc.createCard(OWNER, { ...card, links: [feedbackLink],
      refs: ['unit:first', 'unit:second'].map(id => ({ kind: 'commitment', id })) });
    if (!made.ok) throw new Error(made.error);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-promises-'));
    try {
      feedbackRepo(root).publish(report(made.cardId));
      expect(svc.addEvidence(AGENT, made.cardId, { itemId: 'd1', text: 'First result.' }))
        .toMatchObject({ ok: true, evidenceId: expect.any(String), message: expect.stringContaining('promises') });
      expect(svc.view(made.cardId)!.card.done).toBe(false);
    } finally {
      vi.unstubAllEnvs();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'design feedback fixture' });
    }
  }, 30_000);

  it('returns the saved evidence id when an earlier item predates approval', () => {
    const { svc } = makeService();
    const made = svc.createCard(AGENT, { ...card, links: [feedbackLink],
      doneWhen: [...card.doneWhen, { ...card.doneWhen[0], id: 'd2', text: 'Compare tabs' }] });
    if (!made.ok) throw new Error(made.error);
    const id = made.cardId;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-progress-'));
    try {
      feedbackRepo(root).publish(report(id));
      const approve = () => expect(svc.tap(OWNER, id, { action: 'approve', materialHash: svc.view(id)!.card.materialHash }).ok).toBe(true);
      approve();
      expect(svc.addEvidence(AGENT, id, { itemId: 'd1', text: 'Initial result.' }).ok).toBe(true);
      // The owner takes the approval back and gives it again: the first result is now older than the approval.
      expect(svc.tap(OWNER, id, { action: 'withdraw-approval' }).ok).toBe(true);
      approve();
      const saved = svc.addEvidence(AGENT, id, { itemId: 'd2', text: 'Compared.' });
      const current = svc.view(id)!.card;
      expect(current.done).toBe(false);
      expect(current.evidence).toHaveLength(2);
      expect(saved).toMatchObject({ ok: true, evidenceId: current.evidence.find(x => x.itemId === 'd2')!.id,
        message: expect.stringContaining('older than the approval') });
    } finally {
      vi.unstubAllEnvs();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'design feedback fixture' });
    }
  }, 30_000);

  it('accepts Review only after every comparison and names a mixed-in machine rule that needs a test', () => {
    const { svc } = makeService();
    const made = svc.createCard(OWNER, { ...card, links: [feedbackLink] });
    if (!made.ok) throw new Error(made.error);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-review-'));
    try {
      const repo = feedbackRepo(root);
      const full = report(made.cardId).replace('tests/tabs.test.ts', 'Review only')
        .replace('breaking DS-TABS-1.', 'breaking DS-TABS-1 and DS-TABS-2.')
        .replace('| DS-TABS-1 | Added | 1 |', '$&\n| DS-TABS-2 | Added | 1 |');
      const width = standard.replace('DS-TABS-1', 'DS-TABS-2').replace('Tab labels', 'Tab width');
      const both = standard + '\n' + width;
      const mixed = '## Machine-checkable rules at a glance\n| DS-TABS-2 | Width |\n## Tabs\n'
        + standard + '\n' + width.replace('review.', 'machine.');
      repo.publish(full, mixed);
      expect(svc.addEvidence(AGENT, made.cardId, { itemId: 'd1', text: 'Checked both rules.' }))
        .toMatchObject({ ok: true, message: expect.stringMatching(/DF-8765.*regression test.*DS-TABS-2/) });
      expect(svc.view(made.cardId)!.card.done).toBe(false);
      repo.publish(full.replace(/^\| Mac .+$/m, ''), both);
      expect(svc.claimDone(AGENT, made.cardId)).toMatchObject({ detail: { message: expect.stringContaining('Mac') } });
      repo.publish(full, both);
      expect(svc.claimDone(AGENT, made.cardId).ok).toBe(true);
      expect(svc.view(made.cardId)!.card.done).toBe(true);
    } finally {
      vi.unstubAllEnvs();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'design feedback fixture' });
    }
  }, 30_000);

  it('checks the diagnosis, earned rule, web page and version, shipped comparison and regression file before closing', () => {
    const { svc } = makeService();
    const made = svc.createCard(OWNER, { ...card, links: [feedbackLink] });
    if (!made.ok) throw new Error(made.error);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-card-'));
    try {
      const repo = feedbackRepo(root);
      const full = report(made.cardId);
      const cases = [
        ['', standard, 'this card'],
        [full.replace('Web, iPhone, Mac', 'All'), standard, 'by name'],
        [full.replace('2.4 | 2.4', '2.10 | 2.9'), standard, 'Web'],
        [full.replace('tests/tabs.test.ts', 'App: mobile/labels (stated, not checked)'), standard, 'regression'],
        [full.replace('## Diagnosis', '## Notes'), standard, 'diagnosis'],
        [full, standard.replace('Earned from', 'Source'), 'Earned from'],
        [full.replace('| Web | /tabs |', '| Web | |'), standard, 'Web'],
        [full.replace('2.4 | 2.4', ' | '), standard, 'Web'],
        [full.replace('shipped 7 | shipped 7', 'shipped 7 | shipped 6'), standard, 'iPhone'],
        [full.replace('shipped 9 | shipped 9', '9 | 9'), standard, 'Mac'],
        [full.replace('tabs.test.ts', 'absent.test.ts'), standard, 'regression'],
        [full.replace('Regression check', 'Notes'), standard, 'regression'],
        [full.replace(made.cardId, 'wc_aaaaaaaaaaaaaaaa'), standard, 'this card'],
      ];
      for (const [text, rules, reason] of cases) {
        repo.publish(text, rules);
        expect(svc.addEvidence(AGENT, made.cardId, { itemId: 'd1', text: 'Checked.' }), reason)
          .toMatchObject({ ok: true, message: expect.stringContaining(reason) });
        expect(svc.view(made.cardId)!.card.done).toBe(false);
      }
      expect(svc.view(made.cardId)!.card.evidence).toHaveLength(cases.length);
      const app = full.replace('Web, iPhone, Mac', 'Mac').replace('shipped 9 | shipped 9', 'shipped 9 | shipped 10')
        .replace('tests/tabs.test.ts', 'App: mobile/labels');
      repo.publish(app);
      expect(svc.claimDone(AGENT, made.cardId).ok).toBe(false);
      repo.publish(app.replace('mobile/labels', 'mobile/labels (stated, not checked)'));
      expect(svc.claimDone(AGENT, made.cardId).ok).toBe(true);
    } finally {
      vi.unstubAllEnvs();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'design feedback fixture' });
    }
  }, 60_000);
});

describe('WorkBoardService — who may write what', () => {
  let t: ReturnType<typeof makeService>;
  beforeEach(() => { t = makeService(); });
  it('opposite peer writes both stand on every computer and do not move the work', () => {
    const make = () => {
      const made = t.svc.createCard(AGENT, card);
      if (!made.ok) throw new Error('create');
      return made.cardId;
    };
    const a = make(), b = make(), c = make();
    const peer = makeService();
    peer.svc.apply(t.journal);
    const before = t.svc.view(a);
    expect(t.svc.setBlock).toBeTypeOf('function');
    expect(t.svc.cardLinks(a, () => true)).toEqual({ blockedBy: [], blocks: [] });
    expect(t.svc.setBlock(AGENT, a, a, true)).toMatchObject({ status: 400, error: 'same-card' });
    expect(t.svc.setBlock(AGENT, a, b, true).ok).toBe(true);
    expect(t.svc.setBlock(AGENT, b, c, true).ok).toBe(true);
    expect(t.svc.setBlock(AGENT, c, a, true).ok).toBe(true);
    expect(peer.svc.setBlock(AGENT, b, a, true).ok).toBe(true);
    peer.svc.apply(t.journal);
    t.svc.apply(peer.journal);
    for (const id of [a, b, c]) {
      expect(t.svc.cardLinks(id, () => true)).toEqual(peer.svc.cardLinks(id, () => true));
    }
    const ids = (links: Array<{ cardId: string }>) => links.map(link => link.cardId).sort();
    const first = t.svc.cardLinks(a, () => true);
    expect(ids(first.blockedBy)).toEqual([b]);
    expect(ids(first.blocks)).toEqual([b, c].sort());
    expect(ids(t.svc.cardLinks(b, () => true).blockedBy)).toEqual([a, c].sort());
    expect(t.svc.view(a)).toEqual(before);
  });

  it('concurrent passes from one revision elect one owner without changing execution', () => {
    const made = t.svc.createCard(AGENT, card); if (!made.ok) throw new Error('create');
    const id = made.cardId;
    const peer = makeService();
    peer.svc.apply(t.journal);
    const before = t.svc.view(id);
    expect(t.svc.assignment).toBeTypeOf('function');
    expect(t.svc.assignment(id)).toBeUndefined();
    expect(t.svc.passOwner(AGENT, id, null, 'agent', () => false).ok).toBe(true);
    expect(peer.svc.passOwner(OWNER, id, null, 'owner', () => false).ok).toBe(true);
    t.svc.apply(peer.journal);
    peer.svc.apply(t.journal);
    expect(t.svc.assignment(id)).toEqual(peer.svc.assignment(id));
    expect(t.svc.assignment(id)?.to).toEqual({ personKey: t.svc.ownerKey() });
    expect(t.svc.passOwner(OWNER, id, null, 'agent', () => false)).toMatchObject({ status: 409 });
    expect(t.svc.view(id)).toEqual(before);
    const personal = t.svc.createCard(OWNER, card); if (!personal.ok) throw new Error('create');
    const first = t.svc.passOwner(AGENT, personal.cardId, null, 'owner', () => false);
    if (!first.ok) throw new Error(first.error);
    expect(t.svc.passOwner(AGENT, personal.cardId, first.recordId, 'agent', () => false)).toMatchObject({ status: 403, error: 'card-owner-required' });
  });


  it('the agent creates a card; it needs approval and is not workable (an inward agent-work card reads not-started, an outward one needs-approval)', () => {
    const r = t.svc.createCard(AGENT, card);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const v = t.svc.view(r.cardId)!;
    // agent-work-cards-default §1: an agent-work card without approval is `not-started` (never a per-card ask).
    expect(v.status).toBe('not-started');
    expect(v.card.workable).toBe(false);
    const o = t.svc.createCard(AGENT, { ...card, outward: true }); if (!o.ok) throw new Error('create');
    expect(t.svc.view(o.cardId)!.status).toBe('needs-approval');
  });
  it('a member cannot create a card or tap; a scoped session cannot create', () => {
    expect(t.svc.createCard(MEMBER, card)).toMatchObject({ ok: false, error: 'owner-required' });
    expect(t.svc.createCard({ kind: 'session', conversationKey: 'x' }, card)).toMatchObject({ ok: false, error: 'scoped-session-cannot-create' });
    const r = t.svc.createCard(AGENT, card); if (!r.ok) throw new Error('create');
    expect(t.svc.tap(MEMBER, r.cardId, { action: 'hold' })).toMatchObject({ ok: false, error: 'owner-required' });
  });
  it('the agent and a scoped session can never tap', () => {
    const r = t.svc.createCard(AGENT, card); if (!r.ok) throw new Error('create');
    expect(t.svc.tap(AGENT, r.cardId, { action: 'approve' })).toMatchObject({ ok: false, status: 403, error: 'person-required' });
    expect(t.svc.tap({ kind: 'session', conversationKey: r.conversationKey }, r.cardId, { action: 'approve' })).toMatchObject({ ok: false, error: 'person-required' });
  });
  it('a scoped session reaches only the card whose conversation is its own', () => {
    const a = t.svc.createCard(AGENT, card); if (!a.ok) throw new Error('create');
    const b = t.svc.createCard(AGENT, { ...card, title: 'Other' }); if (!b.ok) throw new Error('create');
    expect(t.svc.edit({ kind: 'session', conversationKey: a.conversationKey }, a.cardId, { recommendation: 'x' }).ok).toBe(true);
    expect(t.svc.edit({ kind: 'session', conversationKey: a.conversationKey }, b.cardId, { recommendation: 'x' })).toMatchObject({ ok: false, status: 404 });
  });
  it('only the agent or the team owner may carry a card', () => {
    expect(t.svc.createCard(AGENT, { ...card, carrier: { personKey: 'adriana' } })).toMatchObject({ ok: false, error: 'carrier-not-allowed' });
    expect(t.svc.createCard(AGENT, { ...card, carrier: { personKey: 'justin' } }).ok).toBe(true);
  });
  it('outward defaults to false for the agent and true for a person (agent-work-cards-default §1)', () => {
    const r = t.svc.createCard(AGENT, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z' }] }); if (!r.ok) throw new Error('create');
    expect(t.svc.view(r.cardId)!.card.outward).toBe(false);
    const o = t.svc.createCard(OWNER, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z' }] }); if (!o.ok) throw new Error('create');
    expect(t.svc.view(o.cardId)!.card.outward).toBe(true);
  });
  it('a card with no done item is refused', () => {
    expect(t.svc.createCard(AGENT, { ...card, doneWhen: [] })).toMatchObject({ ok: false, error: 'done-item-required' });
  });
});

describe('WorkBoardService — limits and the credential check', () => {
  it('refuses a credential in the need, an answer or evidence, naming the field', () => {
    const t = makeService();
    expect(t.svc.createCard(AGENT, { ...card, need: 'use sk-ant-abcdefghijklmnop' })).toMatchObject({ ok: false, error: 'credential-refused', detail: { field: 'need' } });
    const r = t.svc.createCard(OWNER, card); if (!r.ok) throw new Error('create');
    expect(t.svc.addEvidence(AGENT, r.cardId, { itemId: 'd1', text: 'key sk-ant-abcdefghijklmnop' })).toMatchObject({ ok: false, error: 'credential-refused' });
    const q = t.svc.setWaitingOn(AGENT, r.cardId, { principal: { personKey: 'justin' }, question: { text: 'Which?' } }); if (!q.ok) throw new Error('q');
    expect(t.svc.tap(OWNER, r.cardId, { action: 'answer', questionId: q.questionId, answer: 'sk-ant-abcdefghijklmnop' })).toMatchObject({ ok: false, error: 'credential-refused' });
  });
  it('refuses a field over its limit with the field and limit named; nothing is truncated', () => {
    const t = makeService();
    expect(t.svc.createCard(AGENT, { ...card, title: 'x'.repeat(301) })).toMatchObject({ ok: false, error: 'over-limit', detail: { field: 'title', limit: 300 } });
    expect(t.svc.createCard(AGENT, { ...card, title: 'x'.repeat(300) }).ok).toBe(true);
  });
  it('the daily ceiling refuses the agent with the reset time and ways through, and does not count person-written cards', () => {
    const t = makeService({ maxAgentCardsPerDay: 2 });
    expect(t.svc.createCard(AGENT, card).ok).toBe(true);
    expect(t.svc.createCard(OWNER, card).ok).toBe(true);
    expect(t.svc.createCard(AGENT, card).ok).toBe(true);
    const r = t.svc.createCard(AGENT, card);
    expect(r).toMatchObject({ ok: false, error: 'daily-card-ceiling' });
    expect(t.svc.createCard(OWNER, card).ok).toBe(true);
  });
  it('the soft budget never refuses; it reports overSoftBudget', () => {
    const t = makeService({ softOpenCards: 2 });
    const ask = { ...card, outward: true }; // an ask waits on the owner; an inward agent-work card does not
    t.svc.createCard(AGENT, ask); t.svc.createCard(AGENT, ask);
    const r = t.svc.createCard(AGENT, ask);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.overSoftBudget).toMatchObject({ softOpenCards: 2 });
  });
  it('settings patches must be positive whole numbers; a free check below 60 s is refused', () => {
    expect(validateSettingsPatch({ softOpenCards: 10 })).toEqual({ ok: true });
    expect(validateSettingsPatch({ softOpenCards: 0 })).toMatchObject({ ok: false, field: 'softOpenCards' });
    expect(validateSettingsPatch({ pickup: { freeCheckMinSeconds: 30 } })).toMatchObject({ ok: false, field: 'pickup.freeCheckMinSeconds' });
    expect(validateSettingsPatch({ pickup: { maxSpendingAttempts: 1 } })).toEqual({ ok: true });
    expect(validateSettingsPatch({ softOpenCard: 10 })).toMatchObject({ ok: false, field: 'softOpenCard' });
    expect(validateSettingsPatch({ limits: { titel: 10 } })).toMatchObject({ ok: false, field: 'limits.titel' });
    expect(resolveWorkBoardSettings({ pickup: { freeCheckMinSeconds: 5, maxSpendingAttempts: 0 } }).pickup).toMatchObject({ freeCheckMinSeconds: 60, maxSpendingAttempts: 3 });
  });
});

describe('WorkBoardService — taps', () => {
  it('an approve on a stale hash is refused stale-card; on the current hash it starts the card', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, card); if (!r.ok) throw new Error('create');
    expect(t.svc.tap(OWNER, r.cardId, { action: 'approve', materialHash: 'f'.repeat(64) })).toMatchObject({ ok: false, error: 'stale-card' });
    const h = t.svc.view(r.cardId)!.card.materialHash;
    expect(t.svc.tap(OWNER, r.cardId, { action: 'approve', materialHash: h }).ok).toBe(true);
    expect(t.svc.view(r.cardId)!.card.workable).toBe(true);
  });
  it('a tap whose title hash does not match the card is refused', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, card); if (!r.ok) throw new Error('create');
    const h = t.svc.view(r.cardId)!.card.materialHash;
    expect(t.svc.tap(OWNER, r.cardId, { action: 'approve', materialHash: h, titleHash: sha256Hex('other title') })).toMatchObject({ ok: false, error: 'stale-card' });
    expect(t.svc.tap(OWNER, r.cardId, { action: 'approve', materialHash: h, titleHash: sha256Hex(card.title) }).ok).toBe(true);
  });
  it('restricting taps are accepted whatever the card state', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, card); if (!r.ok) throw new Error('create');
    for (const action of ['hold', 'withdraw-approval', 'archive']) expect(t.svc.tap(OWNER, r.cardId, { action }).ok).toBe(true);
    expect(t.svc.tap(OWNER, r.cardId, { action: 'reopen', claimId: `wc:${r.cardId}:c:deadbeef` }).ok).toBe(true);
  });
  it('answering a replaced question says so and names the replacement', () => {
    const t = makeService();
    const r = t.svc.createCard(OWNER, card); if (!r.ok) throw new Error('create');
    const q1 = t.svc.setWaitingOn(AGENT, r.cardId, { principal: { personKey: 'justin' }, question: { text: 'A?' } }); if (!q1.ok) throw new Error('q1');
    expect(t.svc.setWaitingOn(AGENT, r.cardId, { principal: { personKey: 'justin' }, question: { text: 'B?' } })).toMatchObject({ ok: false, error: 'question-open' });
    const q2 = t.svc.setWaitingOn(AGENT, r.cardId, { principal: { personKey: 'justin' }, question: { text: 'B?' }, supersedes: q1.questionId, reason: 'changed my mind' }); if (!q2.ok) throw new Error('q2');
    expect(t.svc.tap(OWNER, r.cardId, { action: 'answer', questionId: q1.questionId, answer: 'yes' })).toMatchObject({ ok: false, error: 'question-replaced', detail: { replacement: q2.questionId } });
  });
  it('the agent cannot materially edit a finished card; a person can, and it unfinishes', () => {
    const t = makeService();
    const r = t.svc.createCard(OWNER, card); if (!r.ok) throw new Error('create');
    expect(t.svc.addEvidence(AGENT, r.cardId, { itemId: 'd1', text: 'booked #42' }).ok).toBe(true);
    expect(t.svc.claimDone(AGENT, r.cardId).ok).toBe(true);
    expect(t.svc.view(r.cardId)!.status).toBe('done');
    expect(t.svc.edit(AGENT, r.cardId, { need: 'more' })).toMatchObject({ ok: false, error: 'reopen-required' });
    expect(t.svc.edit(OWNER, r.cardId, { need: 'more' }).ok).toBe(true);
    expect(t.svc.view(r.cardId)!.status).not.toBe('done');
  });
  it('a claim before approval is refused not-approved; with missing evidence, evidence-missing', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, { ...card, outward: true }); if (!r.ok) throw new Error('create');
    expect(t.svc.claimDone(AGENT, r.cardId)).toMatchObject({ ok: false, error: 'not-approved' });
    // An inward agent-work card the owner has not let start refuses with its own word (agent-work-cards-default §1).
    const ns = t.svc.createCard(AGENT, card); if (!ns.ok) throw new Error('create');
    expect(t.svc.claimDone(AGENT, ns.cardId)).toMatchObject({ ok: false, error: 'not-started' });
    const o = t.svc.createCard(OWNER, card); if (!o.ok) throw new Error('create');
    expect(t.svc.claimDone(AGENT, o.cardId)).toMatchObject({ ok: false, error: 'evidence-missing' });
  });
  const approveNow = (t: ReturnType<typeof makeService>, id: string) => expect(t.svc.tap(OWNER, id, { action: 'approve', materialHash: t.svc.view(id)!.card.materialHash }).ok).toBe(true);
  it('evidence from before the approval stays on the card but cannot close it; the result recorded after it does', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, { ...card, outward: true }); if (!r.ok) throw new Error('create');
    expect(t.svc.addEvidence(AGENT, r.cardId, { itemId: 'd1', text: 'venue B is free on the day' }).ok).toBe(true);
    approveNow(t, r.cardId);
    expect(t.svc.claimDone(AGENT, r.cardId)).toMatchObject({ ok: false, status: 409, error: 'result-not-recorded', detail: { items: ['d1'] } });
    expect(t.svc.view(r.cardId)!.card.done).toBe(false);
    expect(t.svc.view(r.cardId)!.card.evidence.map((e) => e.text)).toEqual(['venue B is free on the day']);
    expect(t.svc.addEvidence(AGENT, r.cardId, { itemId: 'd1', text: 'booked venue B, confirmation 4471' }).ok).toBe(true);
    expect(t.svc.claimDone(AGENT, r.cardId).ok).toBe(true);
    expect(t.svc.view(r.cardId)!.status).toBe('done');
  });
  it('after a withdrawn and renewed approval the result is recorded once more', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, { ...card, outward: true }); if (!r.ok) throw new Error('create');
    approveNow(t, r.cardId);
    expect(t.svc.addEvidence(AGENT, r.cardId, { itemId: 'd1', text: 'booked venue B' }).ok).toBe(true);
    expect(t.svc.tap(OWNER, r.cardId, { action: 'withdraw-approval' }).ok).toBe(true);
    approveNow(t, r.cardId);
    expect(t.svc.claimDone(AGENT, r.cardId)).toMatchObject({ ok: false, error: 'result-not-recorded' });
    expect(t.svc.addEvidence(AGENT, r.cardId, { itemId: 'd1', text: 'venue B is still booked' }).ok).toBe(true);
    expect(t.svc.claimDone(AGENT, r.cardId).ok).toBe(true);
  });
  it('a machine whose clock runs behind the tap records its result once more after the gap, and nothing is lost', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, { ...card, outward: true }); if (!r.ok) throw new Error('create');
    const at = Date.parse('2026-11-12T20:01:00Z'); // the machine of the tap is a minute ahead
    const tap = buildRecord('tap', r.cardId, { action: 'approve', materialHash: t.svc.view(r.cardId)!.card.materialHash, by: { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true }, at: new Date(at).toISOString() })({ physical: at, logical: 0, node: 'm_b' }, 'm_b')!;
    t.svc.apply([{ data: tap, origin: 'm_b' }]);
    expect(t.svc.view(r.cardId)!.card.approvalValid).toBe(true);
    expect(t.svc.addEvidence(AGENT, r.cardId, { itemId: 'd1', text: 'booked venue B' }).ok).toBe(true);
    expect(t.svc.claimDone(AGENT, r.cardId)).toMatchObject({ ok: false, error: 'result-not-recorded', detail: { items: ['d1'], message: expect.stringContaining('record it as new evidence') } });
    t.advance(61_000);
    expect(t.svc.addEvidence(AGENT, r.cardId, { itemId: 'd1', text: 'booked venue B, confirmation 4471' }).ok).toBe(true);
    expect(t.svc.claimDone(AGENT, r.cardId).ok).toBe(true);
    expect(t.svc.view(r.cardId)!.status).toBe('done');
    expect(t.svc.view(r.cardId)!.card.evidence.map((e) => e.text)).toEqual(['booked venue B', 'booked venue B, confirmation 4471']);
  });
  it('an edit that posts every field records only the field that changed', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, card); if (!r.ok) throw new Error('create');
    const e = t.svc.edit(OWNER, r.cardId, { ...card, title: 'Fixed' });
    expect(e).toMatchObject({ ok: true, changed: ['title'] });
  });
  it('a redacted card refuses every later agent write', () => {
    const t = makeService();
    const r = t.svc.createCard(OWNER, card); if (!r.ok) throw new Error('create');
    expect(t.svc.tap(OWNER, r.cardId, { action: 'redact' }).ok).toBe(true);
    expect(t.svc.edit(AGENT, r.cardId, { recommendation: 'x' })).toMatchObject({ ok: false, error: 'card-removed' });
    expect(t.svc.view(r.cardId)!.status).toBe('removed');
    expect(t.svc.hiddenConversationKeys().has(r.conversationKey)).toBe(true);
  });
  it('a policy change reports how many waiting cards would start', () => {
    const t = makeService();
    t.svc.createCard(AGENT, card); t.svc.createCard(AGENT, { ...card, outward: true });
    expect(t.svc.cardsStartingUnder('outward-only')).toBe(1);
    expect(t.svc.setPolicy(AGENT, 'outward-only')).toMatchObject({ ok: false, error: 'owner-required' });
    expect(t.svc.setPolicy(OWNER, 'outward-only')).toMatchObject({ ok: true, wouldStart: 1 });
  });
});

describe('WorkBoardService — index', () => {
  it('rebuild from the journal reproduces the same views', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, card); if (!r.ok) throw new Error('create');
    t.svc.tap(OWNER, r.cardId, { action: 'approve', materialHash: t.svc.view(r.cardId)!.card.materialHash });
    const before = t.svc.view(r.cardId)!;
    t.svc.rebuild();
    const after = t.svc.view(r.cardId)!;
    expect(after.card.materialHash).toBe(before.card.materialHash);
    expect(after.card.approvalValid).toBe(true);
  });
  it('quiet moves lanes at read time', () => {
    const t = makeService();
    const r = t.svc.createCard(OWNER, card); if (!r.ok) throw new Error('create');
    // A pending pickup exists for the owner-written card, so it is not quiet yet.
    expect(t.svc.view(r.cardId)!.status).toBe('with-agent');
  });
});

describe('transcript lines', () => {
  it('server lines start "Work board:" and the line id is derived from the record id', () => {
    const line = transcriptLineFor('tap', { action: 'approve', by: { kind: 'person', personKey: 'justin', proof: 'pin' }, at: '2026-11-12T20:00:00Z' }, { name: () => 'Justin', when: () => '12:00' });
    expect(line).toBe('Work board: approved by Justin · 12:00');
    expect(lineIdFor('wc:x')).toBe(lineIdFor('wc:x'));
    const ans = transcriptLineFor('tap', { action: 'answer', answer: 'y'.repeat(200), by: { kind: 'person', personKey: 'justin', proof: 'pin' }, at: 'x' }, { name: () => 'Justin', when: () => 'w' })!;
    expect(ans.length).toBeLessThan(200);
  });
});

describe('graduation (Maturation plan)', () => {
  it('nothing is due before day 7; day 7 then day 14 are written once each, from the store', () => {
    const t = makeService();
    expect(t.svc.graduationState()).toMatchObject({ pilotStartedAt: null, due: [] });
    const r = t.svc.createCard(OWNER, card); if (!r.ok) throw new Error('create');
    t.advance(6 * 86_400_000);
    expect(t.svc.graduationState().due).toEqual([]);
    t.advance(2 * 86_400_000);
    expect(t.svc.graduationState().due).toEqual([7]);
    expect(t.svc.graduationPass()).toMatchObject({ written: [7] });
    expect(t.svc.graduationPass()).toMatchObject({ written: [] });
    t.advance(7 * 86_400_000);
    expect(t.svc.graduationPass()).toMatchObject({ written: [14] });
    const st = t.svc.graduationState();
    expect(st.records.map((x) => x.day).sort()).toEqual([14, 7]);
    expect(st.due).toEqual([]);
    t.svc.rebuild();
    expect(t.svc.graduationState().records).toHaveLength(2);
  });
  it('a week with no cards in the window is incomplete, never a pass; an open pickup is counted as not closed', () => {
    const t = makeService();
    expect(t.svc.graduationMetrics(7).decision).toBe('incomplete');
    const r = t.svc.createCard(OWNER, card); if (!r.ok) throw new Error('create');
    const g = t.svc.graduationMetrics(7);
    expect(g.decision).toBe('measured');
    expect(g.metrics).toMatchObject({ cards: 1, pickupCauses: 1, pickupCausesClosed: 0, everyCauseClosed: false });
  });
  it('a graduation record cannot be written by the agent or a person through the store schema', () => {
    const bad = { recordKey: 'wb-graduation:day7', recordType: 'graduation', by: { kind: 'agent' }, at: '2026-11-12T20:00:00Z', day: 7, decision: 'measured', metrics: {} };
    expect(workCardRecordStoreSchema.validate(bad, { countDroppedField: () => {}, countJailReject: () => {} } as never)).toBeNull();
    expect(workCardRecordStoreSchema.validate({ ...bad, by: { kind: 'system' }, decision: 'pass' }, { countDroppedField: () => {}, countJailReject: () => {} } as never)).toBeNull();
    expect(workCardRecordStoreSchema.validate({ ...bad, by: { kind: 'system' } }, { countDroppedField: () => {}, countJailReject: () => {} } as never)).not.toBeNull();
  });
  it('a malformed write is the caller\'s mistake (400 invalid-record), never "store unavailable"', () => {
    const t = makeService();
    for (const bad of [{ ...card, need: undefined }, { ...card, links: [{ label: 'x', url: 'http://insecure.example' }] }, { ...card, doneWhen: [{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }] }, { ...card, due: 'tomorrow' }]) {
      expect(t.svc.createCard(AGENT, bad as never)).toMatchObject({ ok: false, status: 400, error: 'invalid-record' });
    }
    expect(t.journal).toHaveLength(0);
  });
  it('identifier-shaped fields are credential-checked too', () => {
    const t = makeService();
    expect(t.svc.createCard(AGENT, { ...card, source: { conversationKey: 'app:x', messageId: 'sk-ant-abcdefghijklmnop' } })).toMatchObject({ ok: false, error: 'credential-refused', detail: { field: 'source.messageId' } });
  });
  it('the agent names the team owner as "owner"; the server resolves who that is', () => {
    const t = makeService();
    const r = t.svc.createCard(AGENT, { ...card, carrier: 'owner' }); if (!r.ok) throw new Error('create');
    expect(t.svc.view(r.cardId)!.card.carrier).toEqual({ personKey: 'justin' });
    const o = t.svc.createCard(OWNER, card); if (!o.ok) throw new Error('create');
    const q = t.svc.setWaitingOn(AGENT, o.cardId, { principal: 'owner', question: { text: 'Which?' } });
    expect(q.ok).toBe(true);
    expect(t.svc.view(o.cardId)!.card.openQuestion?.principal).toEqual({ personKey: 'justin' });
  });
});
