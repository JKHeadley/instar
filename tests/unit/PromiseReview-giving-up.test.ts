/**
 * What the promise review may do with an old promise, and with one that is given up:
 * an old one is not simply kept; one a person asked for is not given up by us; one they were told of
 * waits for one sentence in the next note; and nothing of that is decided by age alone.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CommitmentTracker, type Commitment } from '../../src/monitoring/CommitmentTracker.js';
import { PromiseReview, resolvePromiseReviewConfig, type FoundMessage, type PromiseReviewConfig, type ReviewDecision } from '../../src/monitoring/PromiseReview.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const DAY = 86_400_000;
const TOPIC = 42;
const WHY = 'nobody needs this list any more';
let root: string;
let tracker: CommitmentTracker;
let cfg: PromiseReviewConfig;
let review: PromiseReview;
let clock: number;
let messages: Map<string, FoundMessage>;
let runs: number;

const said = (id: number, by: 'owner' | 'agent' | 'guest', text: string, daysAgo: number, topic = TOPIC) =>
  messages.set(`${topic}/${id}`, { at: clock - daysAgo * DAY, fromAgent: by === 'agent', fromOwner: by === 'owner', text });
const change = (id: string, over: Partial<Commitment>) =>
  (tracker as unknown as { mutateSync: (id: string, fn: (c: Commitment) => Commitment) => Commitment }).mutateSync(id, (c) => ({ ...c, ...over }));
/** A promise with a settled priority, `ageDays` old. */
function promise(ageDays: number, over: Partial<Commitment> = {}): string {
  const c = tracker.record({ type: 'one-time-action', userRequest: 'compare the two lists', agentResponse: `I will compare list ${Math.random()}`, topicId: TOPIC });
  change(c.id, { createdAt: new Date(clock - ageDays * DAY).toISOString(), priority: 'normal', prioritySetAt: new Date(clock - 2 * DAY).toISOString(), ...over });
  return c.id;
}
const row = (id: string) => tracker.get(id)!;
const decide = async (d: ReviewDecision) => (await review.apply(`run-${++runs}`, [d])).results[0]!;
const giveUp = (id: string, over: Partial<ReviewDecision> = {}) => decide({ id, action: 'archive', kind: 'obsolete', reason: WHY, ...over });
const due = () => (review.queue(50).items as Array<{ id: string }>).map((i) => i.id);
const inDays = (n: number) => new Date(clock + n * DAY).toISOString();

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'promise-giving-up-')));
  const stateDir = path.join(root, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  clock = Date.now(); runs = 0; messages = new Map();
  tracker = new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) });
  cfg = { closureDryRun: false, noteDryRun: false };
  review = new PromiseReview({ tracker, stateDir, projectDir: root, now: () => clock, config: () => resolvePromiseReviewConfig(cfg, true),
    findMessage: (topic, id) => messages.get(`${topic}/${id}`) ?? null });
});
afterEach(() => { tracker.stop(); SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/PromiseReview-giving-up.test.ts' }); });

describe('an old promise', () => {
  it('is not simply kept, stays open, and comes back at the next run', async () => {
    const id = promise(22);
    expect(await decide({ id, action: 'keep' })).toMatchObject({ outcome: 'refused', refusal: 'old-promise-needs-date' });
    expect(row(id).status).toBe('pending');
    expect(due()).not.toContain(id);
    clock += 6 * 3_600_000;
    expect(due()).toContain(id);
  });

  it('is kept as before while it is young, or has a day ahead, or is a standing rule', async () => {
    for (const id of [promise(20), promise(30, { hardDeadlineAt: inDays(3) }), promise(30, { type: 'behavioral' })]) {
      expect(await decide({ id, action: 'keep' })).toMatchObject({ outcome: 'applied' });
    }
    // The pulse of the reminders is no day.
    expect(await decide({ id: promise(30, { nextUpdateDueAt: inDays(1) }), action: 'keep' })).toMatchObject({ refusal: 'old-promise-needs-date' });
  });

  it('takes a new day, rests until then, and is due on that day', async () => {
    const id = promise(30);
    expect(await decide({ id, action: 'redate', date: inDays(12), reason: 'the second list comes then' })).toMatchObject({ outcome: 'applied' });
    expect(row(id)).toMatchObject({ status: 'pending', reviewDateAt: inDays(12), reviewDateCount: 1 });
    expect(row(id).checkInAt).toBeUndefined(); // nothing is sent to a person for it
    clock += 11 * DAY;
    expect(due()).not.toContain(id);
    clock += 1.1 * DAY;
    expect(due()).toContain(id);
  });

  it('refuses a day that is past, too far away or without a reason', async () => {
    const id = promise(30);
    for (const d of [{ date: inDays(-1), reason: WHY }, { date: inDays(91), reason: WHY }, { date: 'soon', reason: WHY }]) {
      expect(await decide({ id, action: 'redate', ...d })).toMatchObject({ refusal: 'redate-needs-day-ahead' });
    }
    expect(await decide({ id, action: 'redate', date: inDays(2), reason: 'later' })).toMatchObject({ refusal: 'redate-needs-reason' });
  });

  it('gets a second new day only with what is missing and who does it, when a person asked for it', async () => {
    const asked = promise(30, { askedMessageId: '7' });
    const own = promise(30);
    for (const id of [asked, own]) await decide({ id, action: 'redate', date: inDays(2), reason: 'the second list comes then' });
    const again: ReviewDecision = { id: asked, action: 'redate', date: inDays(9), reason: 'the list is still not there' };
    expect(await decide(again)).toMatchObject({ refusal: 'second-date-needs-missing-and-who' });
    expect(await decide({ ...again, missing: 'the list of the second shop', who: 'the shop session' })).toMatchObject({ outcome: 'applied' });
    expect(row(asked).reviewDateReason).toContain('missing: the list of the second shop; who: the shop session');
    expect(await decide({ ...again, id: own })).toMatchObject({ outcome: 'applied' });
  });
});

describe('giving up a promise', () => {
  it('without a look into its conversation is refused; one without a conversation needs only a reason', async () => {
    const id = promise(5);
    expect(await giveUp(id)).toMatchObject({ outcome: 'refused', refusal: 'give-up-needs-origin' });
    expect(row(id).status).toBe('pending');
    expect(await giveUp(promise(5, { topicId: undefined }))).toMatchObject({ outcome: 'applied' });
  });

  it('that a person asked for is refused, until their own later word ends it', async () => {
    const id = promise(5);
    said(7, 'owner', 'please compare the two lists', 5.1);
    said(8, 'guest', 'forget the lists', 1);
    said(9, 'owner', 'forget the lists', 1);
    expect(await giveUp(id, { origin: 'asked', originMessage: '7' })).toMatchObject({ refusal: 'request-needs-proof-or-word' });
    expect(row(id)).toMatchObject({ status: 'pending', askedMessageId: '7' }); // the record knows it from now on
    expect(row(id).sourceMessageId).toBeUndefined(); // and no work card opens for an old promise
    expect(await giveUp(id, { origin: 'neither', searched: 'lists, compare, the last week' })).toMatchObject({ refusal: 'request-needs-proof-or-word' });
    const word = (ref: string) => giveUp(id, { evidence: 'they said it is not needed', evidenceRef: { kind: 'message', ref } });
    expect(await word('8')).toMatchObject({ outcome: 'refused' });
    expect(await word('7')).toMatchObject({ outcome: 'refused' }); // the request itself is older than the promise
    expect(await word('9')).toMatchObject({ outcome: 'applied', evidenceRefResolved: true });
    expect(row(id).status).toBe('withdrawn');
  });

  it('that a person was told of waits for its sentence, and closes only on the message that carried it', async () => {
    const id = promise(5);
    const note = 'The comparison of the two lists does not come: the second list was deleted.';
    said(7, 'agent', 'I will compare the two lists', 5);
    const told = (over: Partial<ReviewDecision> = {}) => giveUp(id, { origin: 'told', originMessage: '7', note, ...over });
    expect(await told({ note: undefined })).toMatchObject({ refusal: 'told-needs-note' });
    expect(await told({ originMessage: '99' })).toMatchObject({ refusal: 'origin-message-not-found' });
    expect(review.noteLineFor(TOPIC)).toBeNull();
    expect(await told()).toMatchObject({ outcome: 'refused', refusal: 'waits-for-the-note' });
    expect(row(id).status).toBe('pending');
    expect(review.noteLineFor(TOPIC)).toEqual({ id, text: note });
    expect(review.noteLineFor(43)).toBeNull();
    clock += 2 * DAY;
    said(8, 'agent', 'Today the shop page went live.', 1);
    said(9, 'agent', `Today the shop page went live.\n\n**The comparison** of the two lists does not come: the second list was deleted.`, 0.5);
    const sent = (ref: string) => giveUp(id, { evidence: 'the note carried the sentence', evidenceRef: { kind: 'message', ref } });
    expect(await sent('8')).toMatchObject({ refusal: 'waits-for-the-note' });
    expect(await sent('9')).toMatchObject({ outcome: 'applied' });
    expect(row(id).status).toBe('withdrawn');
    expect(review.noteLineFor(TOPIC)).toBeNull();
  });

  it('gives a note one sentence only, the most important first, and a new day takes it back', async () => {
    said(7, 'agent', 'I will do both', 9);
    const note = (n: number) => ({ origin: 'told' as const, originMessage: '7', note: `Promise number ${n} does not come.` });
    const older = promise(8); const important = promise(3, { priority: 'normal' });
    change(older, { priority: 'low' });
    await giveUp(older, note(1)); await giveUp(important, note(2));
    expect(review.noteLineFor(TOPIC)!.id).toBe(important);
    await decide({ id: important, action: 'redate', date: inDays(3), reason: 'it is wanted after all' });
    expect(review.noteLineFor(TOPIC)!.id).toBe(older);
  });

  it('that nobody asked for and nobody was told of closes with what was searched for, and tells nobody', async () => {
    const id = promise(5);
    expect(await giveUp(id, { origin: 'neither', searched: 'lists' })).toMatchObject({ refusal: 'neither-needs-searched' });
    expect(await giveUp(id, { origin: 'neither', searched: 'lists, compare, the last week' })).toMatchObject({ outcome: 'applied' });
    expect(row(id).resolution).toContain('searched: lists, compare, the last week');
    expect(review.noteLineFor(TOPIC)).toBeNull();
  });

  it('a message of another conversation or of another writer proves nothing', async () => {
    said(7, 'owner', 'please compare', 6, 43);
    said(8, 'agent', 'I will compare', 5);
    expect(await giveUp(promise(5), { origin: 'asked', originMessage: '7' })).toMatchObject({ refusal: 'origin-message-not-found' });
    expect(await giveUp(promise(5), { origin: 'asked', originMessage: '8' })).toMatchObject({ refusal: 'origin-message-not-found' });
  });

  it('a duplicate still closes on the row that carries it on', async () => {
    const kept = promise(5);
    expect(await decide({ id: promise(5), action: 'archive', kind: 'duplicate', duplicateOf: kept, reason: 'the same promise twice' })).toMatchObject({ outcome: 'applied' });
  });
});

describe('the word of the owner', () => {
  it('counts only when it is later than the promise, also for one a person waits for', async () => {
    const id = promise(5, { priority: 'high', everHigh: true });
    said(7, 'owner', 'the lists are nice', 6);
    said(8, 'owner', 'forget the lists', 1);
    const word = (ref: string) => giveUp(id, { origin: 'neither', searched: 'lists, compare, the last week', evidence: 'they said it is not needed', evidenceRef: { kind: 'message', ref } });
    expect((await word('7')).outcome).toBe('refused');
    expect(row(id).status).toBe('pending');
    expect((await word('8')).outcome).toBe('applied');
  });
});

describe('practice mode of the sentence', () => {
  it('records it and keeps the promise open, but asks no session to say it', async () => {
    cfg = { closureDryRun: false };
    said(7, 'agent', 'I will compare the two lists', 5);
    const id = promise(5);
    const note = 'The comparison does not come after all.';
    expect(await giveUp(id, { origin: 'told', originMessage: '7', note })).toMatchObject({ outcome: 'refused', refusal: 'waits-for-the-note' });
    expect(row(id)).toMatchObject({ status: 'pending', noteLine: note });
    expect(review.noteLineFor(TOPIC)).toBeNull();
    const line = JSON.parse(fs.readFileSync(review.auditPath, 'utf8').trim().split('\n').pop()!) as Record<string, unknown>;
    expect(line).toMatchObject({ origin: 'told', noteLine: note, noteDryRun: true });
    cfg = { closureDryRun: false, noteDryRun: false };
    expect(review.noteLineFor(TOPIC)).toEqual({ id, text: note });
  });
});
