import { describe, it, expect } from 'vitest';
import { restorePage } from '../../src/server/chiefOfStaffAgentItemRoute.js';
import {
  foldMeasuredProject, validateMeasureEvent, conditionHash, hlcId, measureRequestKey,
  CHIEF_SESSION_WRITER, CHIEF_LOOP_WRITER, PROJECT_SESSION_WRITER, REVIEW_WRITER,
  type LifecycleEv, type MoveVerifier,
} from '../../src/core/ChiefOfStaffMeasuredItems.js';
import { receiptMatches } from '../../src/core/ChiefOfStaffMeasuredItems.js';

// cos-measured-done-items (docs/specs/cos-measured-done-items.md §§2.3–2.5): tests 2, 6, 7, 14, 16, 18, 20, 22, 23 (fold level).
const B = { physical: 1000, logical: 0, node: 'm1' };
const ROOT = 'telegram:1';
const PROJ = 'telegram:42';
const REVIEWER = 'telegram:777';
const REF = 'a'.repeat(64);
const COND = 'The Agent Management retest passes on the M5 twice';
const NOW = Date.parse('2026-12-21T12:00:00Z');
const okVerifier: MoveVerifier = { noticeReceipt: () => true };
let clock = 2000;
const at = (data: Record<string, unknown>, physical = clock++): LifecycleEv => ({ data: { bindingHlc: B, at: new Date(physical).toISOString(), ...data }, hlc: { physical, logical: 0, node: 'm1' } });

const review = (over: Record<string, unknown> = {}) => at({ event: 'measure-review', by: REVIEW_WRITER, itemId: 'b', checkRef: REF, conditionHash: conditionHash(COND), restoreKey: 'none', verdict: 'agree', reviewerConversation: REVIEWER, session: 'echo-reviewer', ...over });
const designate = (rev: LifecycleEv, over: Record<string, unknown> = {}) => at({ event: 'item-measured', by: CHIEF_SESSION_WRITER, itemId: 'b', checkRef: REF, condition: COND, why: 'A retest result, not a choice', firstReportBy: '2026-12-22T00:00:00Z', expectedBy: '2026-12-28T00:00:00Z', session: 'echo-chief', reviewKey: hlcId(rev.hlc), restoreKey: 'none', ...over });
const notice = (d: LifecycleEv, delivered = true) => at({ event: 'move-notice', by: CHIEF_LOOP_WRITER, itemId: 'b', checkRef: REF, assignmentId: hlcId(d.hlc), messageRef: 'msg-1', delivered });
const restore = () => at({ event: 'item-owner-decision', by: 'owner-tap', itemId: 'b', checkRef: REF });
const report = (d: LifecycleEv, itemState: 'met' | 'not-met', over: Record<string, unknown> = {}) => at({ event: 'agent-item-report', by: PROJECT_SESSION_WRITER, itemId: 'b', checkRef: REF, assignmentId: hlcId(d.hlc), generation: 'none', itemState, evidence: 'run log 42', session: 'echo-am', ...(itemState === 'not-met' ? { nextCheckBy: '2026-12-25T00:00:00Z' } : {}), ...over });

const classify = (c: 'technical' | 'personal' | 'ambiguous', over: Record<string, unknown> = {}, physical?: number) => at({ event: 'item-classification', by: REVIEW_WRITER, itemId: 'b', checkRef: REF, classification: c, reason: 'reviewed', reviewerConversation: REVIEWER, session: 'echo-reviewer', ...over }, physical);
const TECH = classify('technical', {}, 1);

function fold(events: LifecycleEv[], opts: { cls?: boolean; verifier?: MoveVerifier | null; judged?: Array<{ id: string; text: string; checkRef: string }>; checked?: string[]; pass?: boolean; now?: number } = {}) {
  return foldMeasuredProject({
    events: opts.cls === false ? events : [TECH, ...events], bindingHlc: B, projectConversationKey: PROJ, rootConversationKey: ROOT,
    verifier: opts.verifier === null ? undefined : (opts.verifier ?? okVerifier),
    judged: opts.judged ?? [{ id: 'b', text: 'Retest passes', checkRef: REF }],
    ownerChecked: new Set(opts.checked ?? []), deterministicPass: opts.pass ?? true, nowMs: opts.now ?? NOW,
  });
}
const stateOf = (r: ReturnType<typeof fold>, id = 'b') => r.items.find((i) => i.itemId === id)!.state;

describe('moved only after the owner was told (§2.3, test 14)', () => {
  it('a designation with no delivered notice stays the owner\'s, and is listed as a pending notice', () => {
    const r1 = review(); const d = designate(r1);
    const r = fold([r1, d]);
    expect(stateOf(r)).toBe('owner-decision');
    expect(r.active).toBe(false);
    expect(r.noticesPending).toEqual([{ itemId: 'b', assignmentId: hlcId(d.hlc) }]);
  });
  it('a failed delivery keeps it visible; a delivered notice for that exact designation moves it', () => {
    const r1 = review(); const d = designate(r1);
    expect(stateOf(fold([r1, d, notice(d, false)]))).toBe('owner-decision');
    const r = fold([r1, d, notice(d, false), notice(d, true)]);
    expect(stateOf(r)).toBe('measuring');
    expect(r.rule).toBe('measuring');
    expect(r.noticesPending).toEqual([]);
  });
  it('a notice delivered for an older designation never moves a newer one (stale approval)', () => {
    const r1 = review(); const d1 = designate(r1);
    const r2 = review({ conditionHash: conditionHash('other') }); const d2 = designate(r2, { condition: 'other' });
    expect(stateOf(fold([r1, d1, notice(d1), r2, d2]))).toBe('owner-decision');
  });
  it('a restore wins in every arrival order, and a late receipt or retry never revives the designation', () => {
    const r1 = review(); const d = designate(r1); const n = notice(d); const x = restore();
    expect(stateOf(fold([r1, d, x, n]))).toBe('owner-decision'); // restore before the receipt
    expect(stateOf(fold([r1, d, n, x]))).toBe('owner-decision'); // restore after the receipt
    expect(stateOf(fold([r1, d, n, x, notice(d)]))).toBe('owner-decision'); // a retried notice after the restore
  });
  it('a designation in flight across a restore (it saw the old restore key) never moves the item', () => {
    const x = restore();
    const r1 = review(); const late = designate(r1); // restoreKey 'none': it did not see x
    expect(stateOf(fold([x, r1, late, notice(late)]))).toBe('owner-decision');
    const r2 = review({ restoreKey: hlcId(x.hlc) }); const fresh = designate(r2, { restoreKey: hlcId(x.hlc) });
    expect(stateOf(fold([x, r2, fresh, notice(fresh)]))).toBe('measuring');
  });
});

describe('the fold never trusts what it cannot re-check (tests 22, 23; transition off the embedded-review draft)', () => {
  it('no verifier, or a verifier that cannot read the receipt, keeps the item visible', () => {
    const r1 = review(); const d = designate(r1); const n = notice(d);
    expect(stateOf(fold([r1, d, n], { verifier: null }))).toBe('owner-decision');
    expect(stateOf(fold([r1, d, n], { verifier: { noticeReceipt: () => false } }))).toBe('owner-decision');
  });
  it('a forced designation with no review record, and a forced delivered notice, move nothing', () => {
    const d = at({ event: 'item-measured', by: CHIEF_SESSION_WRITER, itemId: 'b', checkRef: REF, condition: COND, why: 'x', firstReportBy: '2026-12-22T00:00:00Z', expectedBy: '2026-12-28T00:00:00Z', session: 'echo-chief', reviewKey: 'nope', restoreKey: 'none' });
    expect(stateOf(fold([d, notice(d)]))).toBe('owner-decision');
  });
  it('the old draft shape (embedded review, no reviewKey) is refused by the validator and moves nothing in the fold', () => {
    const legacy = { event: 'item-measured', by: CHIEF_SESSION_WRITER, itemId: 'b', checkRef: REF, condition: COND, why: 'x', firstReportBy: '2026-12-22T00:00:00Z', expectedBy: '2026-12-28T00:00:00Z', session: 'echo-chief', review: { reviewer: 'echo-reviewer', verdict: 'agree', messageRef: 'm1' } };
    expect(validateMeasureEvent(legacy)).toBeNull();
    const d = at(legacy);
    expect(stateOf(fold([d, notice(d)]))).toBe('owner-decision');
    // The old project-session report (no assignment) and the removed grant/reviewer events are refused too.
    expect(validateMeasureEvent({ event: 'agent-item-report', by: PROJECT_SESSION_WRITER, itemId: 'b', checkRef: REF, itemState: 'not-met', evidence: 'x', session: 's' })).toBeNull();
    expect(validateMeasureEvent({ event: 'item-measure-grant', by: 'owner-tap', itemId: 'b', checkRef: REF, reason: 'x' })).toBeNull();
    expect(validateMeasureEvent({ event: 'measurement-reviewer', by: 'owner-tap', reviewerConversation: REVIEWER })).toBeNull();
  });
});

describe('check A over records (test 22)', () => {
  const cases: Array<[string, Record<string, unknown>]> = [
    ['a dissent', { verdict: 'dissent' }],
    ['a review from the root', { reviewerConversation: ROOT }],
    ['a review from the project\'s own conversation', { reviewerConversation: PROJ }],
    ['another item', { itemId: 'c' }],
    ['another checkRef', { checkRef: 'b'.repeat(64) }],
    ['another condition', { conditionHash: conditionHash('something else') }],
    ['another restore key', { restoreKey: '1.0.m1' }],
    ['another binding', { bindingHlc: { physical: 999, logical: 0, node: 'm1' } }],
  ];
  it.each(cases)('%s never moves the item', (_name, over) => {
    const r1 = review(over); const d = designate(r1);
    expect(stateOf(fold([r1, d, notice(d)]))).toBe('owner-decision');
  });
  it('a reviewer name alone (no review record) never moves the item', () => {
    const d = designate(review(), { reviewKey: 'echo-reviewer' });
    expect(stateOf(fold([d, notice(d)]))).toBe('owner-decision');
  });
  it('a review is spent once: a later designation citing it sends the item back to the owner, with no revival', () => {
    const r1 = review(); const d1 = designate(r1); const n1 = notice(d1);
    expect(stateOf(fold([r1, d1, n1]))).toBe('measuring');
    const d2 = designate(r1, { why: 'again' });
    expect(stateOf(fold([r1, d1, n1, d2, notice(d2)]))).toBe('owner-decision');
  });
});

describe('exclusive states, freshness and rules (§§2.4–2.5)', () => {
  const moved = () => { const r1 = review(); const d = designate(r1); return { evs: [r1, d, notice(d)], d }; };
  it('first-report deadline, not-met with nextCheckBy, met, overdue', () => {
    const { evs, d } = moved();
    expect(stateOf(fold(evs))).toBe('measuring');
    expect(stateOf(fold(evs, { now: Date.parse('2026-12-23T00:00:00Z') }))).toBe('overdue');
    expect(stateOf(fold([...evs, report(d, 'not-met')], { now: Date.parse('2026-12-23T00:00:00Z') }))).toBe('measuring');
    expect(stateOf(fold([...evs, report(d, 'met')]))).toBe('evidence-met');
  });
  it('a report on an old assignment or generation does not count', () => {
    const { evs, d } = moved();
    expect(stateOf(fold([...evs, report(d, 'met', { generation: '5.0.m1' })]))).toBe('measuring');
    expect(stateOf(fold([...evs, report(d, 'met', { assignmentId: '1.0.m1' })]))).toBe('measuring');
  });
  it('mixed project: a personal item keeps the decision rule; complete by measurement only when every item is met', () => {
    const { evs, d } = moved();
    const judged = [{ id: 'b', text: 'Retest passes', checkRef: REF }, { id: 'a', text: 'Choose the plan', checkRef: 'c'.repeat(64) }];
    expect(fold([...evs, report(d, 'met')], { judged }).rule).toBe('decision');
    expect(fold([...evs, report(d, 'met')], { judged, checked: ['a'] }).rule).toBe('confirm');
    expect(fold([...evs, report(d, 'met')]).rule).toBe('complete');
    expect(fold([...evs, report(d, 'met')], { pass: false }).rule).toBeNull();
  });
  it('overdue items ask the project session once per deadline and generation', () => {
    const { evs, d } = moved();
    const late = Date.parse('2026-12-23T00:00:00Z');
    const due = fold(evs, { now: late }).requestsDue;
    expect(due).toHaveLength(1);
    expect(due[0].requestKey).toBe(measureRequestKey(hlcId(d.hlc), 'none', '2026-12-22T00:00:00Z'));
    const sent = at({ event: 'measure-requested', by: CHIEF_LOOP_WRITER, itemId: 'b', requestKey: due[0].requestKey, delivered: true });
    expect(fold([...evs, sent], { now: late }).requestsDue).toEqual([]);
  });
  it('past expectedBy, an unresolved moved item is listed once for the owner line', () => {
    const { evs } = moved();
    expect(fold(evs, { now: Date.parse('2026-12-29T00:00:00Z') }).pastExpected).toHaveLength(1);
  });
  it('a stripped measured record keeps the whole project on the existing path', () => {
    const { evs } = moved();
    const r = fold([...evs, at({ event: 'item-owner-decision', by: 'owner-tap', stripped: true })]);
    expect(r.stripped).toBe(true);
    expect(r.active).toBe(false);
    expect(r.rule).toBeNull();
    expect(r.items.every((i) => !i.moved)).toBe(true);
    expect(stateOf(r)).toBe('owner-decision');
    expect(r.requestsDue).toEqual([]);
  });
  it('the fingerprint changes with every state input (no carry-forward, test 18)', () => {
    const { evs, d } = moved();
    const a = fold(evs).fingerprint;
    expect(fold([...evs, report(d, 'met')]).fingerprint).not.toBe(a);
    expect(fold([...evs, restore()]).fingerprint).not.toBe(a);
    expect(fold(evs, { verifier: null }).fingerprint).not.toBe(a);
  });
});

describe('protection by default (Chief ac12a2ef; test 1 at fold level)', () => {
  const full = () => { const r1 = review(); const d = designate(r1); return [r1, d, notice(d)]; };
  it('an unclassified item (no review at all) never moves, even with a valid designation and delivered notice', () => {
    const r = fold(full(), { cls: false });
    expect(stateOf(r)).toBe('owner-decision');
    expect(r.items[0].classification).toBe('unclassified');
  });
  it('a personal or ambiguous classification blocks for good, even against a later technical proposal', () => {
    for (const c of ['personal', 'ambiguous'] as const) {
      const r = fold([classify(c), classify('technical'), ...full()]);
      expect(r.items[0].classification).toBe('blocked');
      expect(stateOf(r)).toBe('owner-decision');
    }
  });
  it('a classification from the root or the project conversation does not count', () => {
    expect(fold([classify('technical', { reviewerConversation: ROOT }), ...full()], { cls: false }).items[0].classification).toBe('unclassified');
    expect(fold([classify('technical', { reviewerConversation: PROJ }), ...full()], { cls: false }).items[0].classification).toBe('unclassified');
    expect(fold([classify('personal', { reviewerConversation: PROJ }), ...full()]).items[0].classification).toBe('technical');
  });
  it('the owner\'s own mark blocks whatever is recorded', () => {
    const r = fold(full(), { judged: [{ id: 'b', text: 'Retest passes', checkRef: REF, personal: true }] });
    expect(r.items[0].classification).toBe('blocked');
    expect(stateOf(r)).toBe('owner-decision');
  });
  it('a classification on another checkRef (the owner edited the item text) does not carry over', () => {
    expect(fold([classify('technical', { checkRef: 'f'.repeat(64) }), ...full()], { cls: false }).items[0].classification).toBe('unclassified');
  });
  it('a stripped classification record keeps the project on the existing path', () => {
    const r = fold([at({ event: 'item-classification', by: REVIEW_WRITER, stripped: true }), ...full()]);
    expect(r.stripped).toBe(true);
    expect(stateOf(r)).toBe('owner-decision');
  });
  it('the validator refuses a classification outside the three values or without a reason', () => {
    expect(validateMeasureEvent({ event: 'item-classification', by: REVIEW_WRITER, itemId: 'b', checkRef: REF, classification: 'maybe', reason: 'r', reviewerConversation: REVIEWER, session: 's' })).toBeNull();
    expect(validateMeasureEvent({ event: 'item-classification', by: REVIEW_WRITER, itemId: 'b', checkRef: REF, classification: 'personal', reviewerConversation: REVIEWER, session: 's' })).toBeNull();
    expect(validateMeasureEvent({ event: 'item-classification', by: 'chief-of-staff-session', itemId: 'b', checkRef: REF, classification: 'technical', reason: 'r', reviewerConversation: REVIEWER, session: 's' })).toBeNull();
  });
});

describe('check B source: the Telegram topic log (Jobs and Projects 948af216)', () => {
  it('only our own outbound row with exactly the notice id, in the root topic, is a receipt', async () => {
    const { telegramNoticeReceipt } = await import('../../src/core/ChiefOfStaffMeasuredItems.js');
    const text = 'Moved to agents: Retest passes. Why: measurable. Restore: https://x/restore?t=abc';
    const log = [
      { messageId: 41, topicId: 1, text, fromUser: true },   // an inbound copy of the same text and link
      { messageId: 42, topicId: 1, text, fromUser: false },  // another outbound message, same text and link, other id
      { messageId: 43, topicId: 9, text, fromUser: false },  // the right id shape in another topic
    ];
    expect(telegramNoticeReceipt(log, 1, '41')).toBeNull();
    expect(telegramNoticeReceipt(log, 1, '43')).toBeNull();
    expect(telegramNoticeReceipt(log, 1, '44')).toBeNull();
    expect(telegramNoticeReceipt(log, 1, 'abc')).toBeNull();
    expect(telegramNoticeReceipt(log, null, '42')).toBeNull();
    const r = telegramNoticeReceipt(log, 1, '42')!;
    expect(r).toEqual({ messageRef: '42', outbound: true, status: 'delivered', conversationKey: 'telegram:1', text });
    // The pending notice recorded id 40: the receipt for 42 does not satisfy it, though the text and link match.
    expect(receiptMatches(r, { messageRef: '40', root: 'telegram:1', itemText: 'Retest passes', why: 'measurable', restoreAction: 'https://x/restore?t=abc' })).toBe(false);
    expect(receiptMatches(r, { messageRef: '42', root: 'telegram:1', itemText: 'Retest passes', why: 'measurable', restoreAction: 'https://x/restore?t=abc' })).toBe(true);
  });
});

describe('only the loop writes measured records (§2.3)', () => {
  it('no other module calls the record builder', async () => {
    const { execFileSync } = await import('node:child_process');
    const files = execFileSync('git', ['grep', '-l', '--untracked', 'buildMeasureEvent', '--', 'src'], { encoding: 'utf8' }).trim().split('\n').sort();
    expect(files).toEqual(['src/core/ChiefOfStaffLoop.ts', 'src/core/ChiefOfStaffStore.ts']);
  });
});

describe('the restore page shows a project\'s own words as text, never as markup', () => {
  const hostile = `<img src=x onerror="alert(1)"></strong><script>alert('x')</script> & more`;
  it.each(['current', 'superseded', 'restored'])('%s: item text and project title are escaped', (state: string) => {
    const loop = { restoreView: () => ({ itemText: hostile, projectTitle: hostile, state }) };
    const { status, html } = restorePage(loop as never, 'k', 'i', 't', 'NONCE');
    expect(status).toBe(200);
    expect(html).not.toContain('<img');
    expect(html).not.toContain("alert('x')</script>");
    expect(html.split('&#60;img src=x onerror=&#34;alert(1)&#34;&#62;').length - 1).toBe(2);
    // The only script is the page's own, and it carries the nonce.
    expect((html.match(/<script/g) ?? []).length).toBe((html.match(/<script nonce="NONCE">/g) ?? []).length);
  });
});
