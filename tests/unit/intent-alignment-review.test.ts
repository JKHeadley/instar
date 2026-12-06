/**
 * User Intent Alignment: the standing review (docs/specs/user-intent-alignment.md §6, §8, §10).
 * Outcome, not movement: a merged PR alone is never done; a judge that over-claims falls back; a stuck request is
 * routed to its owner session once per episode. Real store, intake and reads; GitHub, npm and the model are faked.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IntentStore } from '../../src/intentAlignment/IntentStore.js';
import { SourceKeyStore } from '../../src/intentAlignment/SealedQuotes.js';
import { IntentIntake } from '../../src/intentAlignment/IntentIntake.js';
import { IntentReads } from '../../src/intentAlignment/IntentReads.js';
import { IntentReview, type ReviewSeams, type ProjectView } from '../../src/intentAlignment/IntentReview.js';
import { fromTelegram } from '../../src/intentAlignment/IntentCatchUp.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const message = (p: string, label: string): string => new RegExp(`<<<${label}\\n([\\s\\S]*?)\\n>>>${label}`).exec(p)?.[1] ?? '';
const firstCandidate = (p: string): string | null => /<<<CANDIDATES\n(ir-[0-9a-f]+)/.exec(p)?.[1] ?? null;

let dir: string; let now: number; let store: IntentStore; let intake: IntentIntake; let review: IntentReview;
let stateAnswer: (p: string) => string; let compareStatus: string; let sent: Array<{ session: string; body: string; ep: string }>; let accept: boolean;
let summaries: string[]; let confinedRoom: boolean; let projectList: ProjectView[];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-review-'));
  now = Date.parse('2026-12-02T18:00:00.000Z');
  store = new IntentStore({ stateDir: dir, machineId: 'm1', now: () => now });
  const keys = new SourceKeyStore(dir);
  compareStatus = 'behind'; sent = []; accept = true; summaries = []; confinedRoom = false; projectList = [];
  stateAnswer = () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 24, reason: 'working' });
  const ask = async (p: string, _tier: string, component: string): Promise<string> => {
    if (component.startsWith('intent-intake')) { const t = message(p, 'MESSAGE'); return JSON.stringify({ asks: [{ kind: 'new-request', quotes: [t.split('.')[0]], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] }); }
    if (component === 'intent-capture') { const t = message(p, 'REPLY'); return JSON.stringify({ items: [{ id: firstCandidate(p), quote: t.split('.')[0], claim: /merged/.test(t), statedTime: null }] }); }
    if (component === 'intent-state') return stateAnswer(p);
    if (component === 'intent-surface') return '{"surfaces":[]}';
    if (component === 'intent-rank') { const ids = [...p.matchAll(/^(ir-[0-9a-f]+):/gm)].map((m) => m[1]); return JSON.stringify({ order: ids, reasons: {} }); }
    return '{}';
  };
  const deps = { machineId: 'm1', ownerPersonKey: () => 'owner-p', deviceRecord: () => null, telegramOwnerId: () => 111, teamPersonForTelegramId: () => null, slackOwnerId: () => null, teamPersonForSlackId: () => null };
  intake = new IntentIntake({ store, keys, identify: deps, scrub: (t) => t, now: () => now, timeZone: () => 'UTC', isConfined: () => confinedRoom, ask, defer: (fn) => fn(), enabled: () => true });
  const reads = new IntentReads({
    getLocal: async () => ({ status: 200, body: {} }),
    gh: async (args) => args[1] === 'graphql' ? { data: { repository: { p4321: { number: 4321, state: 'MERGED', title: 'Devices rename', mergeCommit: { oid: 'abc123' } } } } } : { status: compareStatus },
    latestRelease: async () => '1.3.2215', repo: 'JKHeadley/instar', devicesOf: () => [], documentsIn: () => [],
  }, () => now);
  const seams: ReviewSeams = {
    store, intake, keys, reads, ask, now: () => now, holdsLease: () => true, enabled: () => true, repo: 'JKHeadley/instar',
    commitments: () => ({ rows: [], fresh: true }), projects: () => projectList, sessionFor: (ck) => (ck === 'telegram:42' ? 'echo-devices' : null),
    cardCarrier: () => null, cardState: () => null, chiefOfStaffSession: () => 'echo-cos',
    sendHandoff: async (session, _s, body, ep) => { sent.push({ session, body, ep }); return accept; },
    upsertSummary: async (_t, md) => { summaries.push(md); return { id: 'doc-1', url: 'https://example.invalid/docs/doc-1' }; },
    toChiefOfStaff: async () => {}, effort: () => new Map(), machines: () => ['m1'], messageLink: () => null, degradation: () => {},
  };
  review = new IntentReview(seams);
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/intent-alignment-review.test.ts' }); });

const row = (id: number, text: string, fromUser = true) => fromTelegram({ messageId: id, topicId: 42, text, fromUser, timestamp: new Date(now - 3_600_000 + id * 1000).toISOString(), telegramUserId: 111, forwarded: false } as never)!;

async function askAndMerge(): Promise<string> {
  intake.receipt(row(1, 'Rename the Phones page to Devices'));
  await intake.queue.drain();
  intake.receipt(row(2, 'PR 4321 merged with the Devices rename. It is in review', false));
  await intake.queue.drain();
  return [...store.fold(false).requests.keys()][0];
}

describe('IntentReview.evaluate', () => {
  it('a merged PR that is not in the published release is landed-not-live, never done', async () => {
    const id = await askAndMerge();
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['pr4321'], expectedHours: 24, reason: 'merged' });
    await review.run('full');
    const r = store.fold(false).requests.get(id)!;
    expect(r.state).toBe('landed-not-live');
    expect(r.evidence.some((e) => e.readId === 'release-pr4321' && e.measured && /NOT in published release/.test(e.summary))).toBe(true);
  });

  it('a merged PR inside the release may be judged done when the judge cites the outcome read', async () => {
    const id = await askAndMerge();
    compareStatus = 'ahead';
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['release-pr4321'], expectedHours: 24, reason: 'live' });
    await review.run('full');
    expect(store.fold(false).requests.get(id)!.state).toBe('done');
  });

  it('a judge that cites movement for done is refused and the labelled fallback applies', async () => {
    const id = await askAndMerge();
    compareStatus = 'ahead';
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['pr4321'], expectedHours: 24, reason: 'merged' });
    await review.run('full');
    expect(store.fold(false).requests.get(id)!.state).not.toBe('done');
    expect(review.stats.fallbacks).toBeGreaterThan(0);
  });

  it('a challenge after done reopens the request at once', async () => {
    const id = await askAndMerge();
    compareStatus = 'ahead';
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['release-pr4321'], expectedHours: 24, reason: 'live' });
    await review.run('full');
    // He says it is still not right; the receipt is written as a re-judged challenge.
    now += 2 * 3_600_000;
    const rc = intake.receipt(row(3, 'The Devices page still says Phones'))!;
    await intake.queue.drain();
    store.put({ ...(store.fold(false).receipts.find((x) => x.sourceKey === rc.sourceKey)!), status: 'judged', rejudged: true, asks: [{ kind: 'challenges-done', targetId: id, projectTag: null, dueAt: null, priorityWeight: 0 }] });
    expect(store.fold(false).requests.get(id)!.state).toBe('stalled');
    // The judge still answers "done", but nothing he challenged has changed since: the hold keeps it stalled.
    let offered = '';
    stateAnswer = (p) => { offered = /Allowed states \(choose one of these only\): ([^.]*)\./.exec(p)?.[1] ?? ''; return JSON.stringify({ state: 'done', cite: ['release-pr4321'], expectedHours: 24, reason: 'live' }); };
    now += 3_600_000;
    await review.run('full');
    expect(offered).toContain('open'); // the judge was asked
    expect(offered).not.toContain('done');
    expect(store.fold(false).requests.get(id)!.state).toBe('stalled');
  });
});

describe('IntentReview routing and summary', () => {
  it('routes a stalled request to the session serving its chat, once per episode, and writes the summary', async () => {
    const id = await askAndMerge();
    // A false claim: the reply said "merged" (a claim of finished work) but nothing is live.
    stateAnswer = () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 24, reason: 'not live' });
    await review.run('full');
    expect(store.fold(false).requests.get(id)!.state).toBe('in-progress');
    expect(sent).toHaveLength(1);
    expect(sent[0].session).toBe('echo-devices');
    expect(sent[0].body).toContain(id);
    expect(sent[0].body).not.toContain('Rename the Phones page'); // his words go by id, never copied into a message
    now += 4 * 3_600_000;
    await review.run('light');
    expect(sent).toHaveLength(1); // same episode: no second message
    expect(summaries[0]).toContain('What you have asked for');
    expect(summaries[0]).not.toContain('Rename the Phones page');
  });

  it('a confined request goes to the session of its own place, never to its project session', async () => {
    confinedRoom = true;
    stateAnswer = () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 24, reason: 'not live' });
    projectList = [{ key: 'proj-devices', title: 'Devices', conversationKey: 'telegram:42', session: 'echo-project', priority: null, active: true }];
    const id = await askAndMerge();
    expect(store.fold(false).requests.get(id)!.confined).toBe(true);
    await review.run('full');
    expect(sent.map((s) => s.session)).toEqual(['echo-devices']);
  });

  it('without confinement the same request goes to its project session', async () => {
    stateAnswer = () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 24, reason: 'not live' });
    projectList = [{ key: 'proj-devices', title: 'Devices', conversationKey: 'telegram:42', session: 'echo-project', priority: null, active: true }];
    await askAndMerge();
    await review.run('full');
    expect(sent.map((s) => s.session)).toEqual(['echo-project']);
  });

  it('an unaccepted handoff is retried and after three attempts shown as stuck, no handler', async () => {
    accept = false;
    await askAndMerge();
    stateAnswer = () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 24, reason: 'not live' });
    await review.run('full');
    now += 3_600_000; await review.run('light');
    now += 3_600_000; await review.run('light');
    const eps = store.fold(false).episodes;
    expect(eps).toHaveLength(1);
    expect(eps[0].status).toBe('no-handler');
    expect(sent).toHaveLength(3);
  });

  it('does nothing without the lease or when switched off', async () => {
    const off = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s, holdsLease: () => false });
    expect(await off.tick()).toBe('none');
  });

  it('a failing pass records a failed pass and keeps the previous summary link', async () => {
    await askAndMerge();
    await review.run('full');
    const broken = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s, upsertSummary: async () => { throw new Error('documents down'); } });
    now += 25 * 3_600_000;
    const rec = await broken.run('full');
    expect(rec.ok).toBe(false);
    expect(rec.summaryDocId).toBe('doc-1');
  });
});
