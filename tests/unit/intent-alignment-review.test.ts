/**
 * User Intent Alignment: the standing review (docs/specs/user-intent-alignment.md §6, §8, §10).
 * Outcome, not movement: a merged PR alone is never done; a judge that over-claims falls back; a stuck request is
 * routed to its owner session once per episode. Real store, intake and reads; GitHub, npm and the model are faked.
 */
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { buildCommitmentsSyncPage, CommitmentReplicaStore, mergeCommitmentViews } from '../../src/core/CommitmentsSync.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { projectViews } from '../../src/intentAlignment/runtime.js';
import { EvolutionManager } from '../../src/core/EvolutionManager.js';
import { IntentStore } from '../../src/intentAlignment/IntentStore.js';
import { INTENT_REQUEST_STORE } from '../../src/intentAlignment/IntentRecords.js';
import { seal, SourceKeyStore } from '../../src/intentAlignment/SealedQuotes.js';
import { IntentIntake } from '../../src/intentAlignment/IntentIntake.js';
import { IntentReads, type SurfaceId } from '../../src/intentAlignment/IntentReads.js';
import { IntentReview, type ReviewSeams, type ProjectView, type CommitmentView } from '../../src/intentAlignment/IntentReview.js';
import { isOpen } from '../../src/intentAlignment/IntentLedger.js';
import { fromTelegram, IntentCatchUp } from '../../src/intentAlignment/IntentCatchUp.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const message = (p: string, label: string): string => new RegExp(`<<<${label}\\n([\\s\\S]*?)\\n>>>${label}`).exec(p)?.[1] ?? '';
const firstCandidate = (p: string): string | null => /<<<CANDIDATES\n(ir-[0-9a-f]+)/.exec(p)?.[1] ?? null;

let reviewSeams: ReviewSeams;
let dir: string; let now: number; let store: IntentStore; let intake: IntentIntake; let review: IntentReview;
let stateAnswer: (p: string) => string; let compareStatus: string; let release: string; let githubDown: boolean; let prState: string; let sent: Array<{ session: string; body: string; ep: string }>; let accept: boolean;
let ownerKey: string | null; let cosLines: string[]; let effort: Map<string, number>; let mayJudgeOld: () => boolean; let judged: string[]; let read: string[];
let summaries: string[]; let confinedRoom: boolean; let checkedFile: string | null; let projectList: ProjectView[]; let chiefChat: string | null; let promised: CommitmentView[]; let changedFiles: string[]; let filed: Array<{ id: string; title: string; createdAt: string }> = [];
let holdersFile: string | null; let running: string[]; let zone: string; let replicas: Array<{ origin: string; data: Record<string, unknown>; hlcPhysical: number }>;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-review-'));
  now = Date.parse('2026-12-02T18:00:00.000Z');
  store = new IntentStore({ stateDir: dir, machineId: 'm1', now: () => now, loadReplicas: (name) => (name === INTENT_REQUEST_STORE ? replicas : []) });
  const keys = new SourceKeyStore(dir);
  compareStatus = 'behind'; release = '1.3.2215'; githubDown = false; prState = 'MERGED'; sent = []; accept = true; summaries = []; confinedRoom = false; checkedFile = null; projectList = []; chiefChat = 'telegram:43'; promised = []; changedFiles = ['src/core/Tide.ts'];
  replicas = []; holdersFile = null; running = ['echo-reef', 'echo-tiles']; zone = 'UTC';
  ownerKey = 'owner-p'; cosLines = []; effort = new Map(); mayJudgeOld = () => true; judged = []; read = [];
  stateAnswer = () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 24, reason: 'working' });
  const ask = async (p: string, _tier: string, component: string): Promise<string> => {
    if (component.startsWith('intent-intake')) {
      read.push(p); const t = message(p, 'MESSAGE');
      // A complaint is about the first request offered, if one is.
      if (/still not right/.test(t) && firstCandidate(p)) return JSON.stringify({ asks: [{ kind: 'challenges-done', id: firstCandidate(p), quotes: [t], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'complains' }] });
      return JSON.stringify({ asks: [{ kind: 'new-request', quotes: [t.split('.')[0]], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] }); }
    if (component === 'intent-capture') { const t = message(p, 'REPLY'); return JSON.stringify({ items: [{ id: firstCandidate(p), quote: t.split('.')[0], claim: /merged/.test(t), statedTime: null }] }); }
    if (component === 'intent-state') { judged.push(p); return stateAnswer(p); }
    if (component === 'intent-surface') return '{"surfaces":[]}';
    // Two requests about the battery are the same one; nothing else is.
    if (component === 'intent-merge') { const ids = [...p.matchAll(/^(ir-[0-9a-f]+): [^|\n]*battery/gm)].map((m) => m[1]); return JSON.stringify({ pairs: ids.length === 2 ? [ids] : [] }); }
    if (component === 'intent-rank') { const ids = [...p.matchAll(/^(ir-[0-9a-f]+):/gm)].map((m) => m[1]); return JSON.stringify({ order: ids, reasons: {} }); }
    return '{}';
  };
  const deps = { machineId: 'm1', ownerPersonKey: () => ownerKey, deviceRecord: () => null, telegramOwnerId: () => 111, teamPersonForTelegramId: () => null, slackOwnerId: () => null, teamPersonForSlackId: () => null };
  intake = new IntentIntake({ store, keys, identify: deps, scrub: (t) => t, now: () => now, timeZone: () => 'UTC', isConfined: () => confinedRoom, ask, defer: (fn) => fn(), enabled: () => true });
  const reads = new IntentReads({
    getLocal: async () => ({ status: 200, body: {} }),
    gh: async (args) => githubDown ? JSON.parse('') : args[1] === '--paginate' ? [[], changedFiles.map((filename) => ({ filename }))] : args[1] === 'graphql' ? { data: { repository: { p4321: { number: 4321, state: prState, title: 'Devices rename', mergeCommit: { oid: 'abc123' } } } } } : { status: compareStatus },
    latestRelease: async () => release, repo: 'JKHeadley/instar', devicesOf: () => [], documentsIn: () => filed, ...{ checkedProofs: () => checkedFile }, ...{ holders: () => holdersFile, sessionRuns: (name: string) => running.includes(name), timeZone: () => zone }, ...{ documentTitle: (id: string) => (id.startsWith('0') ? null : `Plan ${id.slice(0, 8)}`) },
  }, () => now);
  const seams: ReviewSeams & { mayJudgeOld: () => boolean } = {
    store, intake, keys, reads, ask, now: () => now, holdsLease: () => true, enabled: () => true, repo: 'JKHeadley/instar',
    appEventId: (key, id) => key === 'gallery' && id === 'photo' ? 'event-a' : undefined,
    appMessageId: (key, id) => key === 'gallery' && id === 'event-a' ? 'photo' : undefined,
    commitments: () => ({ rows: promised, fresh: true }), projects: () => projectList, sessionFor: (ck) => (ck === 'telegram:42' ? 'echo-devices' : ck === 'telegram:43' ? 'echo-cos' : null),
    cardCarrier: () => null, cardState: () => null, chiefOfStaffSession: () => 'echo-cos', chiefOfStaffChat: () => chiefChat,
    sendHandoff: async (session, _s, body, ep) => { sent.push({ session, body, ep }); return accept; },
    upsertSummary: async (_t, md) => { summaries.push(md); return { id: 'doc-1', url: 'https://example.invalid/docs/doc-1' }; },
    toChiefOfStaff: async (l) => { cosLines.push(l); }, effort: () => effort, mayJudgeOld: () => mayJudgeOld(), machines: () => ['m1'], messageLink: () => null, degradation: () => {},
  };
  reviewSeams = seams;
  review = new IntentReview({ ...seams, ...{ projectListStatus: () => ({ registry: 200, work: 200 }) } });
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/intent-alignment-review.test.ts' }); });

const row = (id: number, text: string, fromUser = true) => fromTelegram({ messageId: id, topicId: 42, text, fromUser, timestamp: new Date(now - 3_600_000 + id * 1000).toISOString(), telegramUserId: 111, forwarded: false } as never)!;

async function askAndMerge(words = 'Rename the Phones page to Devices'): Promise<string> {
  intake.receipt(row(1, words));
  await intake.queue.drain();
  intake.receipt(row(2, 'PR 4321 merged with the Devices rename. It is in review', false));
  await intake.queue.drain();
  return [...store.fold(false).requests.keys()][0];
}

describe('Board samples from the existing review', () => {
  it('records a full success once without its summary or counts', async () => {
    const rows: unknown[] = [];
    const pass = await new IntentReview({ ...reviewSeams, passRow: row => rows.push(row) }).run('full');
    expect(pass.ok).toBe(true);
    expect(summaries).toHaveLength(1);
    expect(rows).toEqual([{ event: 'intent-review-pass', kind: 'full', ok: true }]);
  });

  it('records a failed full pass once without its error', async () => {
    const rows: unknown[] = [];
    const pass = await new IntentReview({ ...reviewSeams, passRow: row => rows.push(row),
      upsertSummary: async () => { throw new Error('unavailable'); } }).run('full');
    expect(pass.ok).toBe(false);
    expect(rows).toEqual([{ event: 'intent-review-pass', kind: 'full', ok: false }]);
  });

  it('records a light pass without running a full review', async () => {
    const rows: unknown[] = [];
    const pass = await new IntentReview({ ...reviewSeams, passRow: row => rows.push(row) }).run('light');
    expect(pass.ok).toBe(true);
    expect(summaries).toHaveLength(0);
    expect(rows).toEqual([{ event: 'intent-review-pass', kind: 'light', ok: true }]);
  });

  it('keeps the original result when writing the board sample fails', async () => {
    let attempts = 0;
    const pass = await new IntentReview({ ...reviewSeams, passRow: () => { attempts++; throw new Error('full disk'); } }).run('full');
    expect(pass.ok).toBe(true);
    expect(attempts).toBe(1);
    expect(store.fold(false).passes).toHaveLength(1);
    expect(summaries).toHaveLength(1);
  });
});

describe('IntentReads.surface', () => {
  const surface = async (id: SurfaceId, body: unknown) => (await new IntentReads({
    getLocal: async () => ({ status: 200, body }), repo: 'JKHeadley/instar', devicesOf: () => [], documentsIn: () => [], documentTitle: () => null,
  }).surface(id));
  const rows = (...ids: string[]) => ids.map((id) => ({ id, title: `Title ${id}` }));
  const project = (key: string) => ({ key, title: `Title ${key}` });

  it('counts the entries of a page, not its other lists', async () => {
    const sources = [{ id: 'attention', label: 'the attention queue' }, { id: 'promises', label: 'promises' }];
    expect((await surface('needs', { items: [], sources, couldNotCheck: [] })).read.summary).toBe('the Needs-you list shows 0 item(s)');
    const projects = await surface('work-projects', { projects: [project('a'), project('b')], notInProject: rows('c'), sources });
    expect(projects.read.summary).toBe('the projects list shows 2 item(s)');
    expect(projects.items.map((i) => i.id)).toEqual(['a', 'b']);
    const board = await surface('work-board', { lanes: [{ lane: 'waiting', cards: [] }, { lane: 'with-agent', cards: rows('a', 'b') }, { lane: 'done', cards: rows('c') }] });
    expect(board.read.summary).toBe('the Work Board shows 3 item(s)');
    expect(board.read.detail).toBe('- Title a\n- Title b\n- Title c');
  });

  it('a page that is cut short gives a minimum, and is complete only when nothing but older done cards is left out', async () => {
    const lanes = (more: number, total: number) => ({ lanes: [{ lane: 'waiting-on-you', cards: rows('a'), more }, { lane: 'done', cards: rows('b'), total }] });
    const cut: Array<[SurfaceId, unknown, string, boolean]> = [
      ['needs', { items: rows('a'), truncated: true }, 'the Needs-you list shows at least 1 item(s)', false],
      ['work-board', lanes(1, 1), 'the Work Board shows at least 2 item(s)', false],
      ['work-board', lanes(0, 2), 'the Work Board shows at least 2 item(s)', true],
      ['work-board', lanes(0, 1), 'the Work Board shows 2 item(s)', true],
    ];
    for (const [id, body, summary, complete] of cut) expect(await surface(id, body)).toMatchObject({ complete, read: { summary } });
  });

  it('a page without its list is not measured, never empty', async () => {
    for (const [id, body] of [['needs', { sources: rows('a') }], ['work-projects', {}], ['work-board', { lanes: [{ lane: 'done' }] }]] as Array<[SurfaceId, unknown]>) {
      expect((await surface(id, body)).read).toMatchObject({ measured: false, summary: expect.stringContaining('came without its list') });
    }
  });
});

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

  it('GitHub silent or without a comparison: the state stays, the pass says so; a newer release alone is no news', async () => {
    const id = await askAndMerge();
    const state = () => store.fold(false).requests.get(id)!;
    // "Not Found" instead of a comparison never says that the change is missing in the release.
    compareStatus = '404';
    stateAnswer = () => JSON.stringify({ state: 'landed-not-live', cite: [], expectedHours: 24, reason: 'merged' });
    expect((await review.run('full')).couldNotCheck).toEqual(['releases']);
    expect(state().evidence.find((e) => e.readId === 'release-pr4321')).toMatchObject({ measured: false });
    compareStatus = 'ahead'; sent = []; cosLines = [];
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['release-pr4321'], expectedHours: 24, reason: 'live' });
    expect(await review.run('full')).not.toHaveProperty('couldNotCheck');
    expect(state().state).toBe('done');
    expect([...sent, ...cosLines]).toEqual([]); // closing tells nobody
    const asked = judged.length;
    stateAnswer = () => JSON.stringify({ state: 'open', cite: [], expectedHours: 24, reason: 'nothing to see' });
    githubDown = true; now += 3_600_000;
    expect((await review.run('full')).couldNotCheck).toEqual(['releases']);
    githubDown = false; release = '1.3.2216'; now += 3_600_000;
    await review.run('full');
    expect(state().state).toBe('done');
    expect(judged.length).toBe(asked);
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

  it.each([['MERGED', 'stalled'], ['OPEN', 'done']])('after a challenge the first answer of GitHub closes nothing (pull request %s); a merge after it may', async (first, afterMerge) => {
    githubDown = true; prState = first; compareStatus = 'ahead';
    const id = await askAndMerge();
    const state = () => store.fold(false).requests.get(id)!.state;
    await review.run('full');
    now += 2 * 3_600_000;
    const rc = intake.receipt(row(3, 'The Devices page still says Phones'))!;
    await intake.queue.drain();
    store.put({ ...(store.fold(false).receipts.find((x) => x.sourceKey === rc.sourceKey)!), status: 'judged', rejudged: true, asks: [{ kind: 'challenges-done', targetId: id, projectTag: null, dueAt: null, priorityWeight: 0 }] });
    now += 3_600_000;
    await review.run('full');
    stateAnswer = (p) => JSON.stringify(p.includes('release-pr4321') ? { state: 'done', cite: ['release-pr4321'], expectedHours: 24, reason: 'live' } : { state: 'open', cite: [], expectedHours: 24, reason: 'open' });
    githubDown = false; now += 3_600_000;
    await review.run('full');
    expect(state()).toBe('stalled');
    prState = 'MERGED'; now += 3_600_000;
    await review.run('full');
    expect(state()).toBe(afterMerge);
  });
});

describe('IntentReview — a message that is judged again', () => {
  it('takes its commitment along, and a commitment made for a picture belongs to the message with the words', async () => {
    intake.receipt(row(1, 'Water the fern'));
    intake.receipt(row(100, 'Repair the kettle'));
    await intake.queue.drain();
    const [fern, kettle] = [...store.fold(false).requests.keys()];
    const rc = store.fold(false).receipts.find((r) => r.nativeId === '100')!;
    store.put({ ...rc, asks: [{ kind: 'more-of', targetId: fern }] });
    promised = [{ id: 'CMT-1', originMachineId: 'm1', status: 'pending', sourceConversationKey: 'telegram:42', sourceMessageId: '100', cardId: null } as never];
    const linked = () => { const f = store.fold(false); return [fern, kettle].map((id) => f.requests.get(id)?.link.commitment ?? null); };
    const check = async () => { const f = store.fold(false); const l = review.linkCommitments(f); for (const id of [fern, kettle]) if (f.requests.get(id)) await review.evaluate(f.requests.get(id)!, f, l, true); };
    await check();
    expect(linked()).toEqual(['m1/CMT-1', null]);
    store.put(rc);
    await check();
    expect(linked()).toEqual([null, 'm1/CMT-1']);
    intake.receipt(row(101, '[photo]'));
    promised = [{ ...promised[0], sourceMessageId: '101' }];
    store.put({ ...rc, status: 'judged' });
    const l = review.linkCommitments(store.fold(false));
    expect([...l.byRequest.keys()]).toEqual([kettle]);
  });

  it('the nightly second look keeps the verdict from the words when nobody said what the picture shows', async () => {
    intake.receipt(row(100, 'Repair the kettle'));
    await intake.queue.drain();
    const of = () => store.fold(false).receipts.find((r) => r.nativeId === '100')!;
    store.put({ ...of(), asks: [{ kind: 'conversation' }] });
    intake.receipt(row(101, '[photo]'));
    expect(of().attachment).toBe('unread');
    await review.run('full');
    expect(of()).toMatchObject({ attachment: 'unread', asks: [{ kind: 'new-request' }], earlier: [{ asks: [{ kind: 'conversation' }] }] });
  });
});

describe('IntentReview — a document is delivered where its link was given', () => {
  const link = (digit: string): string => `https://agent.example/docs/${digit.repeat(8)}-1111-4111-8111-111111111111`;
  const say = async (id: number, topicId: number, text: string, fromUser = true) => {
    intake.receipt(fromTelegram({ messageId: id, topicId, text, fromUser, timestamp: new Date(now - 3_600_000 + id * 1000).toISOString(), telegramUserId: 111, forwarded: false } as never)!);
    await intake.queue.drain();
  };
  const delivery = (words: string) => {
    const prompt = judged.find((p) => message(p, 'REQUEST').includes(words))!;
    return /^delivery \[[^\]]*\]: (.*)$/m.exec(message(prompt, 'READS'))?.[1];
  };

  afterEach(() => { filed = []; });

  it('the judge reads which document a reply here linked, apart from the ones filed here', async () => {
    await say(1, 42, 'Write down the sizes of the tiles');
    await say(2, 42, `Here they are: ${link('a')}#top`, false);
    await review.run('full');
    expect(delivery('tiles')).toBe('linked in a reply here since the request, may belong to other work: "Plan aaaaaaaa"');
    filed = [{ id: 'one', title: 'Tiles', createdAt: '' }]; judged = [];
    await review.run('full');
    expect(delivery('tiles')).toBe('documents delivered here since the request: "Tiles"; linked in a reply here since the request, may belong to other work: "Plan aaaaaaaa"');
  });

  it('a document whose title fits never closes a request, however the judge answers', async () => {
    let offered = '';
    stateAnswer = (p) => { offered = /Allowed states \(choose one of these only\): ([^.]*)\./.exec(p)![1]; return JSON.stringify({ state: 'done', cite: ['delivery'], expectedHours: 24, reason: 'the title fits' }); };
    await say(1, 42, 'Measure every tile, write the sizes down and repair the broken ones');
    filed = [{ id: 'one', title: 'The sizes of the tiles', createdAt: '' }];
    await review.run('full');
    expect(offered).toBe('open, in-progress');
    expect([...store.fold(false).requests.values()][0].state).not.toBe('done');
  });

  it('a link that may belong to other work does not keep a request from stalling', async () => {
    stateAnswer = () => JSON.stringify({ state: 'open', cite: [], expectedHours: 2, reason: 'not written' });
    await say(1, 42, 'Write down the sizes of the tiles');
    await review.run('full');
    const before = [...store.fold(false).requests.values()][0].lastOutcomeChangeAt;
    now += 3 * 3_600_000;
    await say(2, 42, `The report of the week: ${link('a')} ${link('0')}`, false);
    now += 3 * 3_600_000;
    await review.run('full');
    const after = [...store.fold(false).requests.values()][0];
    expect(after.evidence.find((e) => e.readId === 'delivery')?.summary).toBe('linked in a reply here since the request, may belong to other work: "Plan aaaaaaaa"');
    expect(after.lastOutcomeChangeAt).toBe(before);
  });

  it('a link given before the request, or in another conversation, does not count', async () => {
    await say(1, 42, 'Write down the sizes of the tiles');
    await say(2, 42, `Here they are: ${link('a')}`, false);
    await say(3, 42, 'Compare three kinds of paint');
    await say(4, 43, 'List the lamps');
    await say(5, 43, `The lamps: ${link('b')}`, false);
    await review.run('full');
    expect(delivery('paint')).toBe('no document delivered in this conversation since the request');
    expect(delivery('lamps')).toBe('linked in a reply here since the request, may belong to other work: "Plan bbbbbbbb"');
    expect(delivery('tiles')).toBe('linked in a reply here since the request, may belong to other work: "Plan aaaaaaaa"');
  });
});

describe('IntentReview — a question is done when it is answered in the conversation', () => {
  const byReply = (): string => JSON.stringify({ state: 'done', cite: ['reply'], expectedHours: 24, reason: 'answered' });
  const only = () => [...store.fold(false).requests.values()][0];
  const say = async (id: number, text: string, fromUser = true) => { const r = intake.receipt(row(id, text, fromUser)); await intake.queue.drain(); return r; };

  const linkedPromise = (status = 'pending'): CommitmentView => ({
    originMachineId: 'm1', id: 'CMT-seat', status, createdAt: new Date(now).toISOString(),
    agentResponse: 'I will check the price', topicId: 42, sourceMessageId: '1',
  });
  async function answered() {
    await say(1, 'Can you confirm whether both seats cost the same?');
    await say(2, 'Both seats cost the same', false);
    stateAnswer = byReply;
    const fold = store.fold(false);
    const req = fold.requests.get(only().id)!;
    const check = () => review.evaluate(req, fold, review.linkCommitments(fold), true);
    return { req, check };
  }

  it('asks for a complete informational answer and keeps repairs separate', async () => {
    const { check } = await answered();
    await check();
    expect(judged[0]).toContain('look into a matter and report the finding');
    expect(judged[0]).toContain('every part of that answer');
    expect(judged[0]).toContain('The repair is asked for too');
    expect(judged[0]).toContain('Nor is the agent\'s own "yes" enough when the person asks to confirm that something is repaired, finished or works');
    expect(only().state).toBe('done');
  });

  it('joins an app message by its conversation and event without guessing from another provider', async () => {
    await say(3, 'Print the photograph');
    const fold = store.fold(false);
    const receipt = fold.receipts[0]!;
    receipt.provider = 'app';
    receipt.conversationKey = 'app:gallery';
    receipt.nativeId = 'event-a';
    const app = { ...linkedPromise(), sourceConversationKey: 'gallery', sourceMessageId: undefined, answersMessages: ['photo'] };
    promised = [app, { ...app, id: 'made', sourceMessageId: 'photo', answersMessages: undefined }, { ...app, id: 'other', sourceConversationKey: 'other' }, { ...app, id: 'guess', answersMessages: [], askedMessageId: 'event-a', sourceConversationKey: 'app:gallery' } as CommitmentView];
    expect(review.linkCommitments(fold).byRequest.get(only().id)?.map(p => p.id)).toEqual([app.id, 'made']);
    // The letter must name the identifier that the link accepts, not the one the receipt is filed under.
    const item = { req: only(), why: 'not recorded', session: 'echo-devices' };
    expect(review.handoffBody([item], fold)).toContain('Message ids: photo.');
    receipt.provider = 'telegram';
    expect(review.handoffBody([item], fold)).toContain('Message ids: event-a.');
  });

  it('keeps an answered question open when a promise is linked afterwards', async () => {
    const { check } = await answered();
    promised = [{ ...linkedPromise(), sourceMessageId: undefined, answersMessages: ['1'] }];
    await check();
    expect(only().link.commitment).toBe('m1/CMT-seat');
    expect(only().state).not.toBe('done');
    expect(review.handoffBody([], store.fold(false))).toContain('answersMessageId');
    expect((await review.run('full')).ok).toBe(true);
    expect(review.stuck(store.fold(false), true).some(item => item.why.includes('not recorded'))).toBe(false);
  });

  it('shows one remote promise once on each request after a later link crosses machines', async () => {
    await say(3, 'Crop the garden photo');
    await say(6, 'Rotate the bridge photo');
    const tracker = new CommitmentTracker({ stateDir: dir, originMachineId: 'm2', liveConfig: new LiveConfig(dir) });
    try {
      const c = tracker.record({ type: 'one-time-action', topicId: 42, sourceMessageId: '3',
        userRequest: 'Prepare the prints', agentResponse: 'I will prepare both prints' });
      const peer = new CommitmentReplicaStore({ stateDir: dir });
      const pull = () => peer.applyPage('m2', buildCommitmentsSyncPage(peer.cursorFor('m2'), {
        ownMachineId: 'm2', advert: tracker.getReplicationAdvert()!, records: tracker.getAll(),
      }));
      pull();
      await tracker.mutate(c.id, x => ({ ...x, answersMessages: ['6', '3'] }));
      pull();
      const rows = mergeCommitmentViews({ ownMachineId: 'm1', own: [], replicas: peer.allReplicas() });
      promised = rows as CommitmentView[];
      const fold = store.fold(false);
      const links = review.linkCommitments(fold);
      expect([...fold.requests.keys()].map(id => links.byRequest.get(id)?.map(p => p.id))).toEqual([[c.id], [c.id]]);
      for (const req of fold.requests.values()) await review.evaluate(req, fold, links, true);
      expect([...store.fold(false).requests.values()].map(r => r.link.commitment)).toEqual(['m2/' + c.id, 'm2/' + c.id]);
    } finally { tracker.stop(); }
  });

  it('keeps a request open while its linked commitment is pending', async () => {
    const { check } = await answered();
    promised = [linkedPromise()];
    await check();
    expect(only().state).not.toBe('done');
    expect(only().evidence.find(e => e.readId === 'open-promise')?.summary).toBe('A promise for this request is still open.');
  });

  it('keeps a missing pending commitment through a failed read until delivery', async () => {
    const { check } = await answered();
    promised = [linkedPromise()];
    await check();
    const fold = store.fold(false);
    await review.evaluate(fold.requests.get(only().id)!, fold, { byRequest: new Map(), fresh: false }, true);
    expect(only().state).not.toBe('done');
    promised = [linkedPromise('delivered')];
    await review.run('full');
    expect(only().state).toBe('done');
  });

  it('keeps a finished answer without a pending promise through a failed read', async () => {
    const { check } = await answered();
    promised = [linkedPromise('delivered')];
    await check();
    const fold = store.fold(false);
    await review.evaluate(fold.requests.get(only().id)!, fold, { byRequest: new Map(), fresh: false }, true);
    expect(only().state).toBe('done');
  });

  it('reopens without counting an unreadable release as delivery', async () => {
    const id = await askAndMerge();
    compareStatus = 'ahead';
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['release-pr4321'], expectedHours: 24, reason: 'live' });
    await review.run('full');
    expect(only().state).toBe('done');
    const previous = only().lastOutcomeChangeAt;
    now += 60000;
    githubDown = true;
    const fold = store.fold(false);
    const req = fold.requests.get(id)!;
    req.promises.push({ replySourceKey: 'followup', at: new Date(now).toISOString(), dueAt: new Date(now + 60000).toISOString(), claim: false, commitment: null });
    await review.evaluate(req, fold, review.linkCommitments(fold), true);
    expect(only()).toMatchObject({ state: 'open', lastOutcomeChangeAt: previous, rankReason: 'A promise for this request is still open.' });
    now += 60001;
    const later = store.fold(false);
    later.requests.get(id)!.promises = req.promises;
    expect(review.stuck(later, false)).toHaveLength(1);
  });

  it('blocks completion until a promised time passes even with unchanged reads', async () => {
    const { req, check } = await answered();
    req.promises = [{ replySourceKey: 'seat', at: new Date(now).toISOString(), dueAt: new Date(now + 60000).toISOString(), claim: false, commitment: null }];
    await check();
    expect(only().state).not.toBe('done');
    now += 60001;
    await check();
    expect(only().state).toBe('done');
  });

  it('accepts a complete answer after the promised time and delivery', async () => {
    const { req, check } = await answered();
    promised = [linkedPromise('delivered')];
    req.promises = [{ replySourceKey: 'seat', at: new Date(now - 90000).toISOString(), dueAt: new Date(now - 60000).toISOString(), claim: false, commitment: null }];
    await check();
    expect(only().state).toBe('done');
  });

  it('does not reopen or rewrite a completed request when its project closes', async () => {
    const { req, check } = await answered();
    projectList = ['ink', 'paper'].map((key) => ({ key, title: key, goal: key, active: true, conversationKey: null, session: null, priority: null }));
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['reply'], project: 'ink' });
    await check();
    expect(only()).toMatchObject({ state: 'done', link: { project: 'ink' } });
    stateAnswer = () => JSON.stringify({ state: 'open', project: 'paper' });
    for (const confirmed of [false, true]) {
      const fold = store.fold(false);
      const current = fold.requests.get(req.id)!;
      const evaluate = () => review.evaluate(current, fold, review.linkCommitments(fold), true);
      if (confirmed) {
        projectList[0].active = true;
        current.confirmedAt = new Date(now).toISOString();
        await evaluate();
        expect(only().evidence.some((e) => e.readId === 'person-confirmed')).toBe(true);
      }
      const before = store.get(`st-${req.id}`, false);
      projectList[0].active = false;
      now += 60000;
      await evaluate();
      expect(judged).toHaveLength(1);
      expect(store.get(`st-${req.id}`, false)).toEqual(before);
    }
  });

  it('accepts later personal confirmation despite a pending commitment', async () => {
    const { req, check } = await answered();
    promised = [linkedPromise()];
    req.confirmedAt = new Date(now).toISOString();
    await check();
    expect(only().state).toBe('done');
    expect(judged).toHaveLength(0);
  });

  it('reopens an answered request when a pending commitment is linked', async () => {
    const { check } = await answered();
    await check();
    expect(only().state).toBe('done');
    promised = [linkedPromise()];
    await review.run('full');
    expect(only().state).not.toBe('done');
    expect(only().evidence.some(e => e.readId === 'open-promise')).toBe(true);
  });

  it('the judge reads the answer that followed the question, and may call it done by it', async () => {
    await say(1, 'Does the window seat cost more?');
    await say(2, 'No, both seats have the same price', false);
    stateAnswer = byReply;
    await review.run('full');
    expect(message(judged[0], 'READS')).toContain('No, both seats have the same price');
    expect(only().state).toBe('done');
    // The record keeps that messages came, never what they said.
    expect(only().evidence.find((e) => e.readId === 'reply')?.summary).toBe('[cited] messages to the person here since the question: 1');
  });

  it('the judge sees the whole message, so a wish beside the question keeps the request open', async () => {
    await say(1, 'Does the window seat cost more. And the aisle? Also book me two seats');
    await say(2, 'No, both seats have the same price', false);
    stateAnswer = byReply;
    await review.run('full');
    expect(message(judged[0], 'READS')).toContain('Also book me two seats');
  });

  it('a message too long to be shown whole is never done by a reply', async () => {
    await say(1, `Does the window seat cost more? ${'The train is long. '.repeat(200)}`);
    await say(2, 'No, both seats have the same price', false);
    stateAnswer = byReply;
    await review.run('full');
    expect(message(judged[0], 'READS')).not.toContain('reply [');
    expect(only().state).not.toBe('done');
  });

  it('offers a complete information request without punctuation and withholds it when unreadable', async () => {
    await say(1, 'List the colours in the sample box');
    await say(2, 'The box contains amber and violet', false);
    stateAnswer = byReply;
    await review.run('full');
    expect(message(judged[0], 'READS')).toContain('The box contains amber and violet');
    expect(only().state).toBe('done');
    const receipt = store.fold(false).receipts[0];
    const key = new SourceKeyStore(dir).get(receipt.sourceKey)!;
    for (const sealedText of [seal(key, '[photo]'), undefined]) {
      store.put({ ...receipt, sealedText });
      now += 60_000;
      await review.run('full');
      expect(message(judged.at(-1)!, 'READS')).not.toContain('reply [');
      expect(only().state).not.toBe('done');
    }
  });

  it('shows a work request alongside later messages without treating them as proof', async () => {
    await say(1, 'Paint the garden fence green');
    await say(2, 'The fence is painted', false);
    await say(3, 'The new sign is ready', false);
    await review.run('full');
    const reads = message(judged[0], 'READS');
    expect(reads).toContain('The fence is painted');
    expect(reads).toContain('The new sign is ready');
    expect(judged[0]).toContain('a statement in it that work is finished never counts');
    expect(only().state).not.toBe('done');
  });

  it('a question asked again after the answer is not done by the earlier answer', async () => {
    await say(1, 'Does the window seat cost more?');
    await say(2, 'I am not sure yet', false);
    const again = (await say(3, 'And now, does it cost more?'))!;
    store.put({ ...(store.fold(false).receipts.find((x) => x.sourceKey === again.sourceKey)!), status: 'judged', rejudged: true, asks: [{ kind: 'more-of', targetId: only().id, projectTag: null, dueAt: null, priorityWeight: 0 }] });
    stateAnswer = byReply;
    await review.run('full');
    expect(only().state).not.toBe('done');
  });

  it('a message does not keep a request from stalling when the question also asked for work', async () => {
    await say(1, 'Why is the gate stuck? Please oil it');
    await say(2, 'The hinge is dry', false);
    stateAnswer = () => JSON.stringify({ state: 'open', cite: [], expectedHours: 2, reason: 'not oiled' });
    await review.run('full');
    const before = only().lastOutcomeChangeAt;
    now += 3 * 3_600_000;
    await say(40, 'I will look at it', false);
    now += 3 * 3_600_000;
    await review.run('full');
    expect(only().lastOutcomeChangeAt).toBe(before);
  });
});

describe('IntentReview — messages rescued later are old and stay silent', () => {
  const DAY = 24 * 3_600_000;
  /** A message receipted while nobody could be recognised as the owner, rescued once the owner resolves. */
  async function rescued(id: number, text: string): Promise<string> {
    const before = new Set(store.fold(false).requests.keys());
    const log = path.join(dir, `log-${id}.jsonl`);
    fs.writeFileSync(log, `${JSON.stringify({ messageId: id, topicId: 42, text, fromUser: true, timestamp: new Date(now - 3_600_000 + id * 1000).toISOString(), telegramUserId: 111, forwarded: false })}\n`);
    const boot = () => new IntentCatchUp({ store, intake, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null }).step();
    ownerKey = null; boot();
    ownerKey = 'owner-p'; boot();
    await intake.queue.drain();
    const old = [...store.fold(false).requests.keys()].find((k) => !before.has(k));
    expect(old).toBeDefined();
    return old!;
  }
  /** Many rescued messages from one log: the first step receipts them, the later ones rescue them. */
  async function rescuedMany(count: number): Promise<void> {
    const log = path.join(dir, 'many.jsonl');
    fs.writeFileSync(log, Array.from({ length: count }, (_, i) => `${JSON.stringify({ messageId: 100 + i, topicId: 42, text: `Request number ${i} is about page ${i}`, fromUser: true, timestamp: new Date(now - 7_200_000 + i * 1000).toISOString(), telegramUserId: 111, forwarded: false })}\n`).join(''));
    const boot = () => new IntentCatchUp({ store, intake, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null });
    ownerKey = null; boot().step();
    ownerKey = 'owner-p'; const sweep = boot();
    for (let i = 0; i <= count / 10; i++) sweep.step();
    await intake.queue.drain();
    expect(store.fold(false).requests.size).toBe(count);
  }
  const letters = () => [...sent.map((s) => s.session), ...cosLines];

  it('three full reviews and a light one send no letter about an old request; a new one is routed as before', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    intake.receipt(row(2, 'PR 4321 merged with the Devices rename. It is in review', false)); // a claim of finished work
    await intake.queue.drain();
    effort = new Map([['elsewhere', 5]]); // most of the day went to something nobody asked for
    stateAnswer = () => '{}'; // no usable answer: a claim of finished work that is not live counts as landed-not-live
    for (let i = 0; i < 3; i++) { await review.run('full'); now += 5 * DAY; }
    await review.run('light');
    const r = store.fold(false).requests.get(old)!;
    expect(r.promises.some((p) => p.claim)).toBe(true); // it has every reason to be routed
    expect(r.state).toBe('landed-not-live');
    expect(letters()).toEqual([]);
    expect(store.fold(false).episodes).toEqual([]);
    // A new message is a new request and works as designed.
    intake.receipt(row(3, 'Show the battery level on the tile'));
    await intake.queue.drain();
    for (let i = 0; i < 2; i++) { await review.run('full'); now += 5 * DAY; }
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((s) => !s.body.includes(old))).toBe(true);
  });

  it('a later message about an old request makes it a current one', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    intake.receipt(row(2, 'PR 4321 merged with the Devices rename. It is in review', false));
    await intake.queue.drain();
    effort = new Map([['elsewhere', 5]]);
    stateAnswer = () => '{}';
    await review.run('full'); now += DAY;
    await review.run('full'); now += DAY;
    expect(store.fold(false).requests.get(old)!.state).toBe('landed-not-live'); // stuck, and still silent
    expect(letters()).toEqual([]);
    const rc = intake.receipt(row(4, 'Is the Devices page done?'))!;
    await intake.queue.drain();
    store.put({ ...(store.fold(false).receipts.find((x) => x.sourceKey === rc.sourceKey)!), asks: [{ kind: 'check-in', targetId: old, projectTag: null, dueAt: null, priorityWeight: 0 }] });
    await review.run('full');
    expect(sent.some((s) => s.body.includes(old))).toBe(true);
    expect(cosLines).toHaveLength(1);
  });

  it('new requests are judged first, and old ones wait when their share of the day is used', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    intake.receipt(row(3, 'Show the battery level on the tile'));
    await intake.queue.drain();
    const current = [...store.fold(false).requests.keys()].find((k) => k !== old)!;
    const finished = await rescued(4, 'Draw a compass on the map');
    const replaced = await rescued(2, 'Put a clock on the tile');
    const expired = await rescued(5, 'Light the pier for the regatta');
    const at = new Date(now - 60_000).toISOString();
    const check = { reader: 'reviewer', worker: 'maker', day: at.slice(0, 10) };
    checkedFile = JSON.stringify({ requests: [
      { ...check, request: finished, verdict: 'finished', rows: [{ finished: true, proof: 'https://example.invalid/map', at }] },
      { ...check, request: replaced, verdict: 'replaced', rows: [{ proof: '3' }] },
      { ...check, request: expired, verdict: 'moment-passed', rows: [{ why: 'The regatta has ended', at }] },
    ] });
    mayJudgeOld = () => false;
    let beforeJudge: string[] = [];
    const answer = stateAnswer;
    stateAnswer = (p) => {
      const requests = store.fold(false).requests;
      beforeJudge = [finished, replaced, expired].map((id) => requests.get(id)!.state);
      return answer(p);
    };
    const pass = await review.run('full');
    expect(beforeJudge).toEqual(['done', 'over', 'over']);
    expect(pass.counts.notReached).toBe(1);
    expect(judged).toHaveLength(1);
    expect(judged[0]).toContain('battery level');
    expect(store.fold(false).requests.get(old)!.checkedAt).toBeNull();
    mayJudgeOld = () => true; judged = []; now += DAY;
    stateAnswer = () => JSON.stringify({ state: 'open', cite: [], expectedHours: 1, reason: 'not started' });
    expect((await review.run('full')).counts.notReached).toBe(0);
    expect(store.fold(false).requests.get(old)!.checkedAt).not.toBeNull();
    expect(store.fold(false).requests.get(current)!.checkedAt).not.toBeNull();
  });

  it('a screen nobody has used waits for judgment when the old share is gone', async () => {
    const request = await rescued(1, 'Show wind speed on the map');
    changedFiles = ['dashboard/console/wind.js'];
    const at = new Date(now - 60_000).toISOString();
    checkedFile = JSON.stringify({ requests: [{
      request, reader: 'reviewer', worker: 'maker', day: at.slice(0, 10),
      verdict: 'finished', rows: [{ finished: true, proof: '#4321', at }],
    }] });
    mayJudgeOld = () => false;
    const pass = await review.run('full');
    expect(judged).toHaveLength(0);
    expect(store.fold(false).requests.get(request)!.checkedAt).toBeNull();
    expect(pass.counts.notReached).toBe(1);
  });

  it('more old requests than one merge looks at do not push a new pair out: it is still joined', async () => {
    await rescuedMany(61);
    intake.receipt(row(3, 'Show the battery level on the tile'));
    intake.receipt(row(4, 'The battery level belongs on the tile'));
    await intake.queue.drain();
    expect(store.fold(false).requests.size).toBe(63);
    mayJudgeOld = () => false;
    await review.run('full');
    expect(store.fold(false).requests.size).toBe(62);
  });

  it('more old requests than the ranking judge sees do not push a new one out: it is ranked first, by the judge', async () => {
    await rescuedMany(26);
    await review.run('full'); now += DAY;
    intake.receipt(row(3, 'Show the battery level on the tile'));
    await intake.queue.drain();
    await review.run('full');
    const current = [...store.fold(false).requests.values()].find((r) => r.sources.some((s) => s.sourceKey.endsWith(':3')))!;
    expect(current.rank).toBe(1);
    expect(current.rankReason ?? '').not.toContain('fallback order');
  });

  it('an old complaint does not reopen a current request that is done', async () => {
    const current = await askAndMerge();
    compareStatus = 'ahead';
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['release-pr4321'], expectedHours: 24, reason: 'live' });
    await review.run('full'); now += DAY;
    expect(store.fold(false).requests.get(current)!.state).toBe('done');
    const log = path.join(dir, 'complaint.jsonl'); // written after the request was made, and rescued only now
    fs.writeFileSync(log, `${JSON.stringify({ messageId: 9, topicId: 42, text: 'The Devices page is still not right', fromUser: true, timestamp: new Date(now - DAY).toISOString(), telegramUserId: 111, forwarded: false })}\n`);
    const boot = () => new IntentCatchUp({ store, intake, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null }).step();
    ownerKey = null; boot();
    ownerKey = 'owner-p'; boot();
    await intake.queue.drain();
    expect(store.fold(false).receipts.find((r) => r.nativeId === '9')!.asks.map((a) => a.kind)).toEqual(['new-request']);
    for (let i = 0; i < 2; i++) { await review.run('full'); now += DAY; }
    expect(store.fold(false).requests.get(current)!.state).toBe('done');
    expect(letters()).toEqual([]);
  });

  it('an old request is not joined with a current one about the same thing, whose dates stay its own', async () => {
    const old = await rescued(1, 'The battery level belongs on the tile');
    await review.run('full'); now += 3_600_000;
    const at = row(3, 'Show the battery level on the tile'); // written after that review
    intake.receipt(at);
    await intake.queue.drain();
    await review.run('full');
    const requests = [...store.fold(false).requests.values()];
    expect(requests).toHaveLength(2);
    expect(requests.find((r) => r.id !== old)!.createdAt).toBe(at.at);
    expect(letters()).toEqual([]);
  });

  it('the light review leaves old requests to the full one, even when they are overdue', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    await review.run('full'); now += 5 * DAY; judged = [];
    expect(Date.parse(store.fold(false).requests.get(old)!.expectedAt!)).toBeLessThan(now);
    await review.run('light');
    expect(judged).toEqual([]);
    await review.run('full');
    expect(judged).toHaveLength(1);
  });

  it('an old message is not compared with requests made after it, a new one is compared with all', async () => {
    intake.receipt(row(3, 'Show the battery level on the tile'));
    await intake.queue.drain();
    const current = [...store.fold(false).requests.keys()][0];
    const old = await rescued(1, 'Rename the Phones page to Devices');
    expect(read[1]).toContain('Rename the Phones page');
    expect(read[1]).not.toContain(current);
    intake.receipt(row(4, 'Is the Devices page done?'));
    await intake.queue.drain();
    expect(read[2]).toContain(current);
    expect(read[2]).toContain(old);
  });

  it('a share of one old request a day reaches each of them in turn', async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 3; i++) ids.push(await rescued(i, `Request number ${i} is about page ${i}`));
    stateAnswer = () => JSON.stringify({ state: 'open', cite: [], expectedHours: 1, reason: 'not started' });
    mayJudgeOld = () => judged.length < 1;
    for (let day = 0; day < 3; day++) { judged = []; await review.run('full'); expect(judged).toHaveLength(1); now += DAY; }
    expect(ids.every((id) => store.fold(false).requests.get(id)!.checkedAt !== null)).toBe(true);
  });

  it('summary separates an old unchecked request from the not-done list', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    const markdown = review.summaryMarkdown(store.fold(false), {});
    expect(markdown).toContain('## Older messages, result not yet checked');
    const sourceKey = store.fold(false).requests.get(old)!.sources[0]!.sourceKey;
    expect(markdown).toContain("I don't have a verified result for 1 request from older messages.");
    expect(markdown).toContain(sourceKey);
    expect(markdown).not.toContain(`${sourceKey} is not started`);
  });

  it('keeps an old request with a measured outcome in the not-done list', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    const request = store.fold(false).requests.get(old)!;
    store.put({
      t: 'state', requestId: old, state: 'open', checkedAt: new Date(now).toISOString(), lastOutcomeChangeAt: null,
      outcomeHash: null, inputHash: 'test', evidence: [{ readId: 'outcome-read', kind: 'outcome', measured: true, summary: 'checked' }],
      link: { project: null, card: null, commitment: null }, ownerSession: null, expectedAt: null, rank: request.rank,
      rankReason: request.rankReason, fallback: false, challengeHoldHash: null,
    });
    const markdown = review.summaryMarkdown(store.fold(false), {});
    expect(markdown).toContain(`${request.sources[0]!.sourceKey} is not started`);
    expect(markdown).not.toContain('## Older messages, result not yet checked');
  });

  it('keeps an old in-progress request in the not-done list', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    const request = store.fold(false).requests.get(old)!;
    store.put({
      t: 'state', requestId: old, state: 'in-progress', checkedAt: new Date(now).toISOString(), lastOutcomeChangeAt: null,
      outcomeHash: null, inputHash: 'test', evidence: [], link: { project: null, card: null, commitment: null },
      ownerSession: null, expectedAt: null, rank: request.rank, rankReason: request.rankReason,
      fallback: false, challengeHoldHash: null,
    });
    const markdown = review.summaryMarkdown(store.fold(false), {});
    expect(markdown).toContain(`${request.sources[0]!.sourceKey} is in progress`);
    expect(markdown).not.toContain('I don\'t have a verified result');
  });

  it('a newer source makes a rescued request current', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    intake.receipt(row(2, 'Is the Devices page done?'));
    await intake.queue.drain();
    const latest = store.fold(false).receipts.find((r) => r.nativeId === '2')!;
    store.put({ ...latest, asks: [{ kind: 'check-in', targetId: old, projectTag: null, dueAt: null, priorityWeight: 0 }] });
    const markdown = review.summaryMarkdown(store.fold(false), {});
    expect(markdown).toContain(`${store.fold(false).requests.get(old)!.sources[0]!.sourceKey} is not started`);
    expect(markdown).not.toContain('older messages.');
  });

  it('keeps old and new requests in their separate lists', async () => {
    const old = await rescued(1, 'Rename the Phones page to Devices');
    intake.receipt(row(2, 'Show the battery level on the tile'));
    await intake.queue.drain();
    const fold = store.fold(false);
    const current = [...fold.requests.values()].find((r) => r.id !== old)!;
    const oldKey = fold.requests.get(old)!.sources[0]!.sourceKey;
    const markdown = review.summaryMarkdown(fold, {});
    expect(markdown).toContain(`${current.sources[0]!.sourceKey} is not started`);
    expect(markdown).toContain(oldKey);
    expect(markdown).not.toContain(`${oldKey} is not started`);
  });

  it('lists the older requests by rank', async () => {
    const texts = ['Rename the Phones page to Devices', 'Show the battery level on the tile', 'Sort the invoices by month'];
    const keys: string[] = [];
    for (const [i, text] of texts.entries()) {
      const id = await rescued(i + 1, text);
      const request = store.fold(false).requests.get(id)!;
      keys.push(request.sources[0]!.sourceKey);
      store.put({
        t: 'state', requestId: id, state: 'open', checkedAt: new Date(now).toISOString(), lastOutcomeChangeAt: null,
        outcomeHash: null, inputHash: 'test', evidence: [], link: { project: null, card: null, commitment: null },
        ownerSession: null, expectedAt: null, rank: 3 - i, rankReason: request.rankReason, fallback: false, challengeHoldHash: null,
      });
    }
    const markdown = review.summaryMarkdown(store.fold(false), {});
    const at = keys.map((key) => markdown.indexOf(key));
    expect(at.every((place) => place > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => b - a));
  });

  it('counts only older requests in the older full-list remainder', async () => {
    await rescuedMany(11);
    const markdown = review.summaryMarkdown(store.fold(false), {});
    expect(markdown).toContain('1 more is in the full list.');
  });

  it('never shows a confined old request and says done when nothing remains', async () => {
    confinedRoom = true;
    await rescued(1, 'Rename the Phones page to Devices');
    const confinedMarkdown = review.summaryMarkdown(store.fold(false), {});
    expect(confinedMarkdown).not.toContain('## Older messages');
    expect(confinedMarkdown).toContain('Everything you asked for is done or withdrawn.');
    const empty = store.fold(false);
    empty.requests.clear(); empty.receipts.length = 0;
    expect(review.summaryMarkdown(empty, {})).toContain('Everything you asked for is done or withdrawn.');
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

describe('IntentReview — a new request gets its owner and its project without waiting for the daily pass', () => {
  const MINUTES = 60_000;
  const project = (key: string, conversationKey: string): ProjectView => ({ key, title: key, conversationKey, session: null, priority: null, active: true });
  /** A project whose record gives its topic as text. */
  const recorded = (key: string, home: string): ProjectView => ({ ...project(key, home), conversationKey: null, home });
  /** A new request, with the project its words name, if any. */
  async function ask(id: number, text: string, projectTag: string | null = null): Promise<string> {
    const rc = intake.receipt(row(id, text))!;
    await intake.queue.drain();
    const judgedReceipt = store.fold(false).receipts.find((x) => x.sourceKey === rc.sourceKey)!;
    if (projectTag) store.put({ ...judgedReceipt, asks: judgedReceipt.asks.map((a) => ({ ...a, projectTag })) });
    return judgedReceipt.asks[0].requestId!;
  }
  const get = (id: string) => store.fold(false).requests.get(id)!;

  it('the next tick after the daily pass checks a new request and names its owner session, once', async () => {
    await review.run('full'); await review.run('light'); // neither pass is due again for hours
    const id = await ask(3, 'Show the battery level on the tile');
    expect(get(id).ownerSession).toBeNull();
    now += 10 * MINUTES;
    expect(await review.tick()).toBe('light');
    expect(get(id).ownerSession).toBe('echo-devices');
    expect(get(id).checkedAt).not.toBeNull();
    now += 10 * MINUTES;
    expect(await review.tick()).toBe('none');
    expect(judged).toHaveLength(1);
  });

  it('an old request is not hurried: the tick leaves it to the daily pass', async () => {
    const log = path.join(dir, 'old.jsonl');
    fs.writeFileSync(log, `${JSON.stringify({ messageId: 1, topicId: 42, text: 'Rename the Phones page to Devices', fromUser: true, timestamp: new Date(now - 60 * MINUTES).toISOString(), telegramUserId: 111, forwarded: false })}\n`);
    const boot = () => new IntentCatchUp({ store, intake, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null }).step();
    ownerKey = null; boot(); ownerKey = 'owner-p'; boot();
    await intake.queue.drain();
    mayJudgeOld = () => false;
    await review.run('full'); await review.run('light');
    const [old] = [...store.fold(false).requests.values()];
    expect(old.checkedAt).toBeNull();
    now += 10 * MINUTES;
    expect(await review.tick()).toBe('none');
    expect(judged).toHaveLength(0);
  });

  it('after a failed pass the next tick does not try again at once; the usual interval does', async () => {
    await review.run('full');
    const broken = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s, commitments: () => { throw new Error('store unreadable'); } });
    const id = await ask(3, 'Show the battery level on the tile');
    now += 10 * MINUTES;
    await broken.run('light');
    expect(broken.stats.failures).toBe(1);
    now += 10 * MINUTES;
    expect(await broken.tick()).toBe('none');
    now += 4 * 60 * MINUTES;
    expect(await broken.tick()).toBe('light');
    expect(get(id).checkedAt).toBeNull();
  });

  it('links the project of the conversation it was written in', async () => {
    projectList = [project('proj-other', 'telegram:7'), project('proj-devices', 'telegram:42')];
    const id = await ask(3, 'Show the battery level on the tile');
    await review.run('full');
    expect(get(id).link.project).toBe('proj-devices');
  });

  it('a project named in the request wins over the conversation it was written in', async () => {
    projectList = [project('proj-devices', 'telegram:42'), project('proj-other', 'telegram:7')];
    const id = await ask(3, 'Show the battery level on the tile', 'proj-other');
    await review.run('full');
    expect(get(id).link.project).toBe('proj-other');
  });

  it('a conversation named as text by exactly one project record gives its request that project; two give none', async () => {
    projectList = [recorded('proj-other', 'telegram:7'), recorded('proj-devices', 'telegram:42'), recorded('proj-tiles', 'telegram:42')];
    const id = await ask(3, 'Show the battery level on the tile');
    await review.run('full');
    expect(get(id).checkedAt).not.toBeNull();
    expect(get(id).link.project).toBeNull();
    projectList.pop();
    now += 60 * MINUTES;
    await review.run('full');
    expect(get(id).link.project).toBe('proj-devices');
    expect(judged).toHaveLength(1);
  });

  it('the chat of the Chief of Staff gives no project by its record', async () => {
    projectList = [recorded('proj-chief', 'telegram:42')]; chiefChat = 'telegram:42';
    const id = await ask(3, 'Show the battery level on the tile');
    await review.run('full');
    expect(get(id).checkedAt).not.toBeNull();
    expect(get(id).link.project).toBeNull();
  });

  it('a request in a conversation without a project stays without one', async () => {
    projectList = [project('proj-other', 'telegram:7')];
    const id = await ask(3, 'Show the battery level on the tile');
    await review.run('full');
    expect(get(id).checkedAt).not.toBeNull();
    expect(get(id).link.project).toBeNull();
  });

  it('a request checked before its project was known gets the link later, without a second judgment', async () => {
    const id = await ask(3, 'Show the battery level on the tile');
    await review.run('full');
    expect(get(id).link.project).toBeNull();
    projectList = [project('proj-devices', 'telegram:42')];
    now += 60 * MINUTES;
    await review.run('full');
    expect(get(id).link.project).toBe('proj-devices');
    expect(judged).toHaveLength(1);
  });

  const withGoal = (key: string, conversationKey: string, over: Partial<ProjectView> = {}): ProjectView => ({ ...project(key, conversationKey), goal: `What ${key} is for`, ...over });
  const answers = (chosen: string) => () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 24, reason: 'working', project: chosen });

  it('the judge chooses from the list for a request without a project, and is not asked again once it has one', async () => {
    projectList = [withGoal('proj-kites', 'telegram:7'), withGoal('proj-tiles', 'telegram:8', { session: 'echo-tiles' })];
    stateAnswer = answers('proj-tiles');
    const id = await ask(3, 'Show the battery level on the tile');
    await review.run('full');
    expect(message(judged[0], 'PROJECTS').split('\n')).toEqual(['proj-kites | proj-kites | What proj-kites is for', 'proj-tiles | proj-tiles | What proj-tiles is for']);
    // The choice sorts the request; it hands it to nobody.
    expect(get(id)).toMatchObject({ link: { project: 'proj-tiles' }, ownerSession: 'echo-devices' });
    stateAnswer = answers('proj-kites');
    now += 73 * 60 * MINUTES;
    projectList.push(recorded('proj-devices', 'telegram:42')); // a record of its conversation never replaces the choice
    await review.run('full');
    expect(judged).toHaveLength(2);
    expect(judged[1]).not.toContain('<<<PROJECTS');
    expect(get(id).link.project).toBe('proj-tiles');
  });

  async function assigned() {
    projectList = [withGoal('inks', 'telegram:7'), withGoal('paper', 'telegram:8'), withGoal('press', 'telegram:9')];
    stateAnswer = answers('inks');
    const id = await ask(3, 'Compare the print samples');
    await review.run('full');
    expect(get(id).link.project).toBe('inks');
    now += MINUTES;
    return id;
  }

  it('asks again on unchanged evidence when the chosen project closes and clears an explicit none', async () => {
    const id = await assigned();
    projectList[0].active = false;
    stateAnswer = answers('none');
    await review.run('full');
    expect(get(id).link.project).toBeNull();
    expect(message(judged[1], 'PROJECTS')).toContain('paper |');
    expect(message(judged[1], 'PROJECTS')).not.toContain('inks |');
  });

  it('respects an owner pause and reconsiders an ordinary pause', async () => {
    const id = await assigned();
    projectList[0].active = false;
    projectList[0].pausedByOwner = true;
    stateAnswer = answers('paper');
    await review.run('full');
    expect(judged).toHaveLength(1);
    expect(get(id).link.project).toBe('inks');
    projectList[0].pausedByOwner = false;
    await review.run('full');
    expect(get(id).link.project).toBe('paper');
    expect(judged).toHaveLength(2);
  });

  it.each(['missing', 'closed'])('keeps a %s link through a failed work list read and checks it after recovery', async (kind) => {
    let work = 200;
    review = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s,
      ...{ projectListStatus: () => ({ registry: 200, work }) } });
    const id = await assigned();
    // Only the work list knows that the owner paused a project, so an inactive one waits for it too.
    if (kind === 'missing') projectList.shift();
    else projectList[0].active = false;
    stateAnswer = answers('press');
    work = 503;
    await review.run('full');
    expect(judged).toHaveLength(1);
    expect(get(id).link.project).toBe('inks');
    work = 200;
    await review.run('full');
    expect(get(id).link.project).toBe('press');
    expect(judged).toHaveLength(2);
  });

  it.each(['registry', 'work'])('keeps the recorded chat project while the %s list is unreadable', async (missing) => {
    const registry = { items: [{ id: 'kiln', telegramTopicId: 42 }] };
    const work = { projects: [{ key: 'telegram:42', conversationKey: 'telegram:42', actions: [] }] };
    let status = { registry: 200, work: 200 };
    review = new IntentReview({ ...reviewSeams, projectListStatus: () => status });
    const id = await ask(3, 'Glaze the sample tiles');
    const pass = async (r: number, w: number) => {
      status = { registry: r, work: w };
      projectList = projectViews(r === 200 ? registry : null, w === 200 ? work : null);
      now += MINUTES;
      await review.run('full');
      return get(id).link.project;
    };

    // A first link can come from Work alone. The registry wins when both answer.
    const initial = missing === 'registry' ? 'kiln' : 'telegram:42';
    expect(await pass(missing === 'registry' ? 200 : 503, 200)).toBe(initial);
    expect(await pass(503, 503)).toBe(initial);
    expect(await pass(missing === 'registry' ? 503 : 200, missing === 'work' ? 503 : 200)).toBe(initial);
    expect(await pass(200, 200)).toBe('kiln');
    expect(await pass(200, 200)).toBe('kiln');
    expect(judged).toHaveLength(1);
  });

  it('follows a chat move with Work sources off and with no list status provider', async () => {
    const off = { projects: [], sources: [{ id: 'chiefOfStaff', state: 'off' }, { id: 'workBoard', state: 'off' }] };
    const id = await ask(3, 'Sort the ceramic stamps');
    for (const key of ['clay', 'glaze', 'tools']) {
      if (key === 'tools') review = new IntentReview(reviewSeams);
      projectList = projectViews({ items: [{ id: key, telegramTopicId: 42 }] }, off);
      await review.run('full');
      expect(get(id).link.project).toBe(key);
    }
    expect(judged).toHaveLength(1);
  });

  it('keeps a named project through default card placements until the card is filed elsewhere', async () => {
    let placement = 'telegram:42';
    review = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s,
      ...{ cardProject: () => placement } });
    promised = [{ id: 'proof', originMachineId: 'm1', status: 'pending', createdAt: new Date(now).toISOString(),
      agentResponse: 'I will check the print', topicId: 42, sourceMessageId: '3', cardId: 'print' }];
    projectList = [project('inks', 'telegram:7'), project('paper', 'telegram:8'), project('here', 'telegram:42'),
      project('desk', 'telegram:43'), project('general', 'telegram:44')];
    const id = await ask(3, 'Check the ink colours', 'inks');
    for (const key of ['telegram:42', 'telegram:43', 'general', 'telegram:8']) {
      placement = key;
      await review.run('full');
      expect(get(id).link.project).toBe(key === 'telegram:8' ? 'paper' : 'inks');
    }
    expect(judged).toHaveLength(1);
  });

  it('follows an active successor without judging again even when the old project is still active', async () => {
    const id = await assigned();
    projectList = projectViews({ items: [
      { id: 'inks', status: 'active', telegramTopicId: '7', links: [{ ref: 'now-part-of:paper' }] },
      { id: 'paper', status: 'active', telegramTopicId: '8' },
    ] }, {});
    await review.run('full');
    expect(get(id).link.project).toBe('paper');
    expect(judged).toHaveLength(1);
  });

  // A record that gives the chat as text never replaces a link once the join is gone: the link could be the judge's own choice.
  it.each([['a number', 42, 'inks'], ['text', '42', 'paper']])('files requests of a joined chat recorded as %s under the successor on every pass', async (_form, topic, afterUndo) => {
    let work = 200;
    review = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s,
      ...{ projectListStatus: () => ({ registry: 200, work }) } });
    const lists = (joined: boolean, status = 'active') => projectViews({ items: [
      { id: 'inks', status: 'active', title: 'Inks', telegramTopicId: topic, links: joined ? [{ ref: 'now-part-of:paper' }] : [] },
      { id: 'paper', status, title: 'Paper', telegramTopicId: '8' },
    ] }, {});
    projectList = lists(false);
    const id = await ask(3, 'Compare the print samples');
    const named = await ask(4, 'Count the spare rolls', 'inks');
    const both = async () => { now += MINUTES; await review.run('full'); return [get(id).link.project, get(named).link.project]; };
    expect(await both()).toEqual(['inks', 'inks']);
    const asked = judged.length;
    projectList = lists(true);
    expect(await both()).toEqual(['paper', 'inks']);
    expect(await both()).toEqual(['paper', 'inks']);
    work = 503;
    expect(await both()).toEqual(['paper', 'inks']);
    work = 200;
    projectList = lists(true, 'paused');
    expect(await both()).toEqual(['inks', 'inks']);
    projectList = lists(true);
    expect(await both()).toEqual(['paper', 'inks']);
    projectList = lists(false);
    expect(await both()).toEqual([afterUndo, 'inks']);
    expect(judged).toHaveLength(asked);
  });

  it('offers neither a former project nor its inactive successor and accepts a different choice', async () => {
    const id = await assigned();
    projectList = projectViews({ items: [
      { id: 'inks', status: 'active', title: 'Inks', links: [{ ref: 'now-part-of:paper' }] },
      { id: 'paper', status: 'paused', title: 'Paper' },
      { id: 'press', status: 'active', title: 'Press' },
    ] }, {});
    stateAnswer = answers('press');
    await review.run('full');
    expect(get(id).link.project).toBe('press');
    expect(message(judged[1], 'PROJECTS')).toBe('press | Press | Press');
  });

  it('honours a card move on unchanged evidence and never reassigns its inactive project', async () => {
    let placement: string | null = null;
    review = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s,
      ...{ cardProject: (key: string) => key === 'sample' ? placement : null } });
    promised = [{ id: 'print', originMachineId: 'm1', status: 'pending', createdAt: new Date(now).toISOString(),
      agentResponse: 'I will compare them', topicId: 42, sourceMessageId: '3', cardId: 'sample' }];
    const id = await assigned();
    placement = 'telegram:8';
    projectList[1].active = false;
    await review.run('full');
    expect(get(id).link.project).toBe('paper');
    expect(judged).toHaveLength(1);
    now += 73 * 60 * MINUTES;
    await review.run('full');
    expect(judged).toHaveLength(2);
    expect(judged[1]).not.toContain('<<<PROJECTS');
    expect(get(id).link.project).toBe('paper');
  });

  it('keeps inactive named and conversation links when a conversation gains a project', async () => {
    const id = await assigned();
    projectList[0].active = false;
    projectList.push(withGoal('local', 'telegram:42', { active: false }));
    const local = await ask(4, 'Sort the offcuts');
    const named = await ask(5, 'Check the ink supply', 'inks');
    stateAnswer = answers('press');
    await review.run('full');
    expect([get(local).link.project, get(named).link.project, get(id).link.project]).toEqual(['local', 'inks', 'local']);
    expect(judged.slice(1).every(p => !p.includes('<<<PROJECTS'))).toBe(true);
  });

  describe('a request nobody has', () => {
    const DAY = 24 * 60 * MINUTES;
    const asked = async (id: number, text: string, topicId = 7): Promise<string> => {
      intake.receipt(fromTelegram({ messageId: id, topicId, text, fromUser: true, timestamp: new Date(now - 3_600_000 + id * 1000).toISOString(), telegramUserId: 111, forwarded: false } as never)!);
      await intake.queue.drain();
      return [...store.fold(false).requests.values()].find((r) => r.sources.some((x) => x.sourceKey.endsWith(`:${id}`)))!.id;
    };
    /** One full review, some days later: the rows of the letter to the Chief of Staff, [request, days, late]. */
    const letter = async (days = 0): Promise<unknown[]> => {
      now += days * DAY; cosLines = [];
      await review.run('full');
      const all = cosLines.filter((l) => l.startsWith('Requests of the owner that nobody has'));
      expect(all.length).toBeLessThan(2);
      expect(all.join()).not.toMatch(/signal|wind|battery/); // never the words
      return [...(all[0] ?? '').matchAll(/^- (\S+), message \S+, project proj-tiles: (\d+) day\(s\)(, LATE)?$/gm)].map((m) => [m[1], Number(m[2]), !!m[3]]);
    };
    /** The words of message `id` name this project. */
    const names = (id: number, projectTag: string): void => {
      const receipt = store.fold(false).receipts.find((x) => x.sourceKey.endsWith(`:${id}`))!;
      store.put({ ...receipt, asks: receipt.asks.map((a) => ({ ...a, projectTag })) });
    };
    const commitment = (id: string): CommitmentView => ({ originMachineId: 'm1', id, status: 'pending', createdAt: new Date(now).toISOString(), agentResponse: 'I will build it', topicId: 7, sourceMessageId: '4' });
    beforeEach(() => { projectList = [project('proj-tiles', 'telegram:7')]; });

    it('puts actions and requests in one internal letter without moving either to the summary', async () => {
      const id = await asked(4, 'Show the signal strength on the tile');
      await letter();
      const work = new EvolutionManager({ stateDir: dir });
      const a = work.addAction({ title: 'Private repair', description: 'secret text', dueBy: '2020-01-01' });
      review = new IntentReview({ ...reviewSeams, evolution: work, projectListStatus: () => ({ registry: 200, work: 200 }) });
      expect(work.refreshActionWork).toBeTypeOf('function');
      work.refreshActionWork(now);
      expect(await letter(1)).toEqual([[id, 1, false]]);
      expect(cosLines.filter(l => l.includes(a.id) || l.includes(id))).toHaveLength(1);
      expect(cosLines.join()).toContain(a.id);
      expect(cosLines.join()).not.toMatch(/Private repair|secret text/);
      expect(summaries.join()).not.toContain(a.id);
      projectList = [];
      expect(await letter(2)).toEqual([]);
      expect(cosLines.join()).toContain(a.id + ', overdue, LATE');
    });

    it('with review off a failed handoff is retried, then the next one waits a day', async () => {
      const work = new EvolutionManager({ stateDir: dir });
      work.addAction({ title: 'New reader', description: 'Internal', dueBy: '2020-01-01' });
      review = new IntentReview({ ...reviewSeams, evolution: work, enabled: () => false });
      expect(work.refreshActionWork).toBeTypeOf('function');
      work.refreshActionWork(now);
      accept = false;
      await review.sendActionsWithoutReview(work);
      accept = true;
      await review.sendActionsWithoutReview(work);
      await review.sendActionsWithoutReview(work);
      expect(sent.map(x => x.session)).toEqual(['echo-cos', 'echo-cos']);
      now += DAY;
      await review.sendActionsWithoutReview(work);
      expect(sent).toHaveLength(3);
    });

    it('stands once in one list from the second review on, the longest wait first, and is late after three days', async () => {
      const first = await asked(4, 'Show the signal strength on the tile');
      expect(await letter()).toEqual([]);
      const second = await asked(5, 'Show the wind on the tile');
      expect(await letter(1)).toEqual([[first, 1, false]]);
      expect(await letter(2)).toEqual([[first, 3, false], [second, 2, false]]);
      expect(await letter(1)).toEqual([[first, 4, true], [second, 3, false]]);
      expect(sent.map((x) => x.session)).not.toContain('echo-cos'); // no letter of its own for one request
    });

    it('the same request twice is one line', async () => {
      await asked(4, 'Show the battery on the tile'); await asked(5, 'The battery should be on the tile');
      await letter();
      expect(await letter(1)).toHaveLength(1);
    });

    it('a session that is off during one review lists nothing', async () => {
      projectList[0].session = 'echo-tiles';
      await asked(4, 'Show the signal strength on the tile');
      await letter();
      for (const session of [null, 'echo-tiles', null, 'echo-tiles']) { projectList[0].session = session; expect(await letter(1)).toEqual([]); }
    });

    it('stays when a session starts later, and leaves when a commitment carries it', async () => {
      const id = await asked(4, 'Show the signal strength on the tile');
      await letter();
      expect(await letter(1)).toHaveLength(1);
      projectList[0].session = 'echo-tiles';
      expect(await letter(3)).toEqual([[id, 4, true]]);
      expect(get(id).ownerSession).toBe('echo-tiles');
      promised = [commitment('CMT-1')];
      expect(await letter(1)).toEqual([]);
      expect(get(id).link.commitment).toBe('m1/CMT-1');
    });

    it('comes back when the commitment ended and the request is still open; a second open one keeps it off', async () => {
      const id = await asked(4, 'Show the signal strength on the tile');
      promised = [commitment('CMT-1')];
      expect(await letter()).toEqual([]);
      promised = [{ ...commitment('CMT-1'), status: 'delivered' }, commitment('CMT-2')];
      for (let i = 0; i < 2; i++) expect(await letter(1)).toEqual([]);
      promised[1].status = 'withdrawn';
      expect(await letter(1)).toEqual([]);
      expect(await letter(1)).toEqual([[id, 1, false]]);
      promised = []; // the machine that holds the commitment cannot be read
      expect(await letter(1)).toEqual([]);
    });

    it('asked in a chat without a session, it belongs to the session in the conversation of its project', async () => {
      projectList = [project('proj-tiles', 'telegram:42')];
      const id = await asked(4, 'Show the signal strength on the tile');
      names(4, 'proj-tiles');
      for (let i = 0; i < 3; i++) expect(await letter(1)).toEqual([]);
      expect(get(id).ownerSession).toBe('echo-devices');
    });

    it('asked in the chat of the Chief of Staff, it is the Chief\'s only when its project is', async () => {
      projectList = [project('proj-tiles', 'telegram:7'), recorded('proj-devices', 'telegram:42'), project('proj-chief', 'telegram:43')];
      const silent = await asked(4, 'Show the signal strength on the tile', 43); names(4, 'proj-tiles');
      await asked(5, 'Show the wind on the tile', 43); names(5, 'proj-devices');
      const chiefs = await asked(6, 'Tell me the battery level each morning', 43);
      await asked(7, 'Plan the summer trip', 44); // a chat without a project
      expect(await letter()).toEqual([]);
      expect(await letter(1)).toEqual([[silent, 1, false]]);
      expect(cosLines.join()).toContain('because they have no project yet: 1.');
      expect(get(chiefs).link.project).toBe('proj-chief');
      projectList = [projectList[1]]; // its project is on no list any more, and the chat has none: say so, do not guess
      await letter(1);
      expect(cosLines.join()).toContain(`${silent}, message telegram:default:telegram:43:4, project unclear (proj-tiles is on no list): 2 day(s)`);
    });

    it('a project recorded by its conversation is found under the key it got later', async () => {
      projectList = [project('telegram:8', 'telegram:8')];
      const id = await asked(4, 'Show the signal strength on the tile', 43); names(4, 'telegram:8');
      expect(await letter()).toEqual([]);
      projectList = [{ ...recorded('proj-tiles', 'telegram:8'), session: 'echo-tiles' }];
      for (let i = 0; i < 2; i++) expect(await letter(1)).toEqual([]);
      projectList[0].session = null;
      expect(await letter(1)).toEqual([]);
      expect(await letter(1)).toEqual([[id, 1, false]]);
      expect(get(id).link.project).toBe('telegram:8');
      projectList[0].pausedByOwner = true;
      expect(await letter(1)).toEqual([]);
    });

    it('a review that cannot read the projects changes nothing and sends nothing', async () => {
      const id = await asked(4, 'Show the signal strength on the tile');
      await letter();
      expect(await letter(1)).toEqual([[id, 1, false]]);
      const all = projectList; projectList = [];
      expect(await letter(1)).toEqual([]);
      expect(cosLines).toEqual([]);
      projectList = all;
      expect(await letter(1)).toEqual([[id, 3, false]]);
    });

    it('leaves when the owner paused its project', async () => {
      await asked(4, 'Show the signal strength on the tile');
      await letter();
      expect(await letter(1)).toHaveLength(1);
      projectList[0].pausedByOwner = true;
      expect(await letter(1)).toEqual([]);
    });

    describe('held by a session with a day', () => {
      const day = (days: number): string => new Date(now + days * DAY).toISOString().slice(0, 10);
      const hold = (request: string, over: object = {}, file: object = {}): void => {
        holdersFile = JSON.stringify({ on: true, requests: [{ request, session: 'echo-reef', day: day(2), at: new Date(now).toISOString(), ...over }], ...file });
      };

      it('leaves the list it already stands on, belongs to that session, and comes back by itself after its day', async () => {
        stateAnswer = () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 72, reason: 'working' }); // not yet due: nothing else asks the judge again
        const id = await asked(4, 'Show the signal strength on the tile');
        await letter();
        expect(await letter(1)).toEqual([[id, 1, false]]);
        const before = get(id); const asks = judged.length;
        hold(id);
        expect(await letter()).toEqual([]);
        expect(get(id)).toMatchObject({ ownerSession: 'echo-reef', state: before.state, waits: null });
        expect(judged).toHaveLength(asks); // who has it is no question for the judge
        expect(await letter(2)).toEqual([]); // the whole of its day counts
        expect(get(id).ownerSession).toBe('echo-reef');
        expect(await letter(1)).toEqual([]); // the first review that finds nobody again
        expect(get(id).ownerSession).toBe(before.ownerSession);
        expect(await letter(1)).toEqual([[id, 1, false]]);
      });

      it('an entry that says less than who, until when and since when holds nothing, and neither does a file that is broken or off', async () => {
        const id = await asked(4, 'Show the signal strength on the tile');
        await letter(); await letter(1);
        const useless: Array<[string, () => void]> = [
          ['day passed', () => hold(id, { day: day(-1) })], ['no day', () => hold(id, { day: undefined })], ['no such day', () => hold(id, { day: '2026-99-01' })],
          ['a session that does not run', () => hold(id, { session: 'echo-kites' })], ['no session', () => hold(id, { session: undefined })],
          ['no time', () => hold(id, { at: undefined })], ['a time without its zone', () => hold(id, { at: new Date(now).toISOString().slice(0, -1) })],
          ['a time to come', () => hold(id, { at: new Date(now + MINUTES).toISOString() })], ['older than the request', () => hold(id, { at: '2026-12-01T00:00:00.000Z' })],
          ['another request', () => hold('ir-0000')], ['off', () => hold(id, {}, { on: false })], ['broken', () => { holdersFile = '{"on": true, "requests": ['; }],
          ['the day is over where the owner lives', () => { zone = 'Pacific/Kiritimati'; hold(id, { day: day(0) }); }],
        ];
        for (const [name, write] of useless) { write(); expect(await letter(), name).toHaveLength(1); expect(get(id).ownerSession, name).toBeNull(); }
        zone = 'Pacific/Pago_Pago'; hold(id, { day: day(0) });
        expect(await letter()).toEqual([]);
      });

      it('a new word of the person about it ends the hold', async () => {
        const id = await asked(4, 'Show the signal strength on the tile');
        hold(id, { day: day(9) });
        await letter();
        expect(get(id).ownerSession).toBe('echo-reef');
        now += 2 * 60 * MINUTES;
        await asked(5, 'The signal strength is still not right');
        expect(get(id).sources).toHaveLength(2);
        await letter();
        expect(get(id).ownerSession).toBeNull();
        hold(id, { day: day(9) }); // written down again, after it was read
        await letter();
        expect(get(id).ownerSession).toBe('echo-reef');
      });

      it('gives a project to a request that has none, only one from the list, and never takes one away', async () => {
        const none = await asked(4, 'Plan the summer trip', 44);
        const has = await asked(5, 'Show the wind on the tile');
        projectList.push(project('proj-trips', 'telegram:9'));
        await letter();
        hold(none, { project: 'proj-boats' });
        await letter();
        expect(get(none)).toMatchObject({ ownerSession: 'echo-reef', link: { project: null } });
        const asks = judged.length;
        hold(none, { project: 'proj-trips' });
        await letter();
        expect(get(none).link.project).toBe('proj-trips');
        hold(has, { project: 'proj-trips' });
        await letter();
        expect(get(has)).toMatchObject({ ownerSession: 'echo-reef', link: { project: 'proj-tiles' } });
        expect(get(none).link.project).toBe('proj-trips'); // the project stays when the hold is over
        expect(judged).toHaveLength(asks);
      });

      it('a confined request and one of a member stay with their own chat', async () => {
        const member = await asked(4, 'Show the signal strength on the tile', 42);
        const receipt = store.fold(false).receipts.find((x) => x.sourceKey.endsWith(':4'))!;
        store.put({ ...receipt, role: 'member' });
        confinedRoom = true;
        const confined = await asked(5, 'Show the wind on the tile', 42);
        await letter();
        for (const id of [member, confined]) {
          hold(id);
          await letter();
          expect(get(id).ownerSession).toBe('echo-devices');
        }
        confinedRoom = false;
        const open = await asked(6, 'Tell me the battery level each morning', 42);
        hold(open);
        await letter();
        expect(get(open).ownerSession).toBe('echo-reef');
      });

      it('after another machine led the review, the hold is back and the newer conclusion of that machine stays', async () => {
        const id = await asked(4, 'Show the signal strength on the tile');
        hold(id, { day: day(9) });
        await letter();
        const mine = store.get(`st-${id}`)!;
        now += MINUTES; // the other machine has no file of holders
        replicas = [{ origin: 'm2', hlcPhysical: now, data: { rec: { ...mine, held: false, ownerSession: 'echo-kites', state: 'landed-not-live', checkedAt: new Date(now).toISOString() } } }];
        now += MINUTES;
        await review.run('light');
        expect(get(id)).toMatchObject({ ownerSession: 'echo-reef', state: 'landed-not-live' });
      });

      it('is not asked for a commitment as well; when it is stuck, its session reads that it holds it', async () => {
        stateAnswer = () => JSON.stringify({ state: 'in-progress', cite: [], expectedHours: 72, reason: 'working' });
        const id = await asked(4, 'Show the signal strength on the tile', 42);
        hold(id, { day: day(9) });
        await letter(); await letter(1);
        expect(sent).toEqual([]);
        now += 2 * 60 * MINUTES;
        await asked(5, 'The signal strength is still not right', 42); // a complaint makes it stuck
        hold(id, { day: day(9) });
        await letter();
        expect(sent.map((x) => x.session)).toEqual(['echo-reef']);
        expect(sent[0].body).toContain('stalled. You hold it until 2026-12-12.');
      });
    });
  });

  it('an answer that is not on the list, or "none", leaves the request without a project', async () => {
    projectList = [withGoal('proj-kites', 'telegram:7')];
    for (const [n, chosen] of [[3, 'none'], [4, 'proj-made-up']] as const) {
      stateAnswer = answers(chosen);
      const id = await ask(n, `Show the signal strength on tile ${n}`);
      await review.run('full');
      expect(get(id)).toMatchObject({ state: 'in-progress', link: { project: null } });
    }
  });

  it('a project named in the request, or of its conversation, is not put to the judge', async () => {
    projectList = [withGoal('proj-kites', 'telegram:7'), withGoal('proj-tiles', 'telegram:8')];
    stateAnswer = answers('proj-tiles');
    const named = await ask(3, 'Show the battery level on the tile', 'proj-kites');
    await review.run('full');
    expect(get(named).link.project).toBe('proj-kites');
    expect(judged[0]).not.toContain('<<<PROJECTS');
  });

  it('a project without a goal to show and a closed one stay out of the question, and a confined request gets no list', async () => {
    projectList = [withGoal('proj-hidden', 'telegram:7', { goal: null }), withGoal('proj-closed', 'telegram:9', { active: false }), withGoal('proj-tiles', 'telegram:8')];
    await ask(3, 'Show the battery level on the tile');
    await review.run('full');
    expect(judged[0]).toContain('proj-tiles');
    expect(judged[0]).not.toMatch(/proj-hidden|proj-closed/);
    confinedRoom = true;
    await ask(4, 'Show the signal strength on the tile');
    await review.run('full');
    expect(judged).toHaveLength(2);
    expect(judged[1]).not.toContain('<<<PROJECTS');
  });
});

describe('IntentReview — a request closes by a proof that somebody opened', () => {
  const get = (id: string) => store.fold(false).requests.get(id)!;
  const ask = async (n: number, text: string): Promise<string> => {
    const before = new Set(store.fold(false).requests.keys());
    intake.receipt(row(n, text)); await intake.queue.drain();
    return [...store.fold(false).requests.keys()].find((id) => !before.has(id))!;
  };
  const part = (over: object = {}) => ({ finished: true, proof: '#4321', at: new Date(now - 60_000).toISOString(), ...over });
  const entry = (request: string, over: object = {}) => ({ request, verdict: 'finished', reader: 'echo-harbour', worker: 'echo-tiles', day: '2026-12-02', rows: [part(), part({ proof: 'https://example.invalid/tide' })], ...over });
  const file = (requests: unknown[], over: object = {}) => { checkedFile = JSON.stringify({ requests, ...over }); };
  const night = async () => { now += 24 * 60 * 60_000; await review.run('full'); };

  it('accepts an independently checked result despite a pending commitment', async () => {
    const id = await ask(3, 'Show the tide on the tile');
    promised = [{ originMachineId: 'm1', id: 'CMT-tide', status: 'pending', createdAt: new Date(now).toISOString(), agentResponse: 'I will add the tide', topicId: 42, sourceMessageId: '3' }];
    file([entry(id)]);
    await review.run('full');
    expect(get(id).state).toBe('done');
    expect(get(id).link.commitment).toBe('m1/CMT-tide');
    expect(judged).toHaveLength(0);
  });

  it('closes without a judge, says who checked it and that the person has not confirmed it, and tells the person that day', async () => {
    const id = await ask(3, 'Show the tide on the tile');
    file([entry(id)]);
    await review.run('full');
    const words = 'checked by echo-harbour on 2026-12-02, not yet confirmed by the person; proof: #4321, https://example.invalid/tide';
    expect(get(id)).toMatchObject({ state: 'done', confirmedAt: null, rankReason: words });
    expect(get(id).evidence[0]).toMatchObject({ readId: 'checked-proof', measured: true, summary: `[cited] ${words}` });
    expect(judged).toHaveLength(0);
    expect(summaries.at(-1)).toContain('checked by echo-harbour on 2026-12-02, not yet confirmed by you; proof: #4321');
  });

  it('a landed change to something people see closes nothing until somebody used it and names the page or the message', async () => {
    const id = await ask(3, 'Show the tide on the tile');
    // The judge would call it done by the only other read there is, a look for documents that found none.
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['delivery'], expectedHours: 24, reason: 'landed' });
    for (const [n, seen] of [[11, 'dashboard/console/tile.js'], [12, 'src/messaging/TideNotice.ts'], [13, 'src/server/approvalPage.ts'], [14, 'src/core/Tide.ts']] as const) {
      changedFiles = ['src/core/Tide.ts', seen];
      for (const proof of n === 14 ? ['https://github.com/example/harbour-app/pull/14'] : [`#${n}`, `https://github.com/JKHeadley/instar/pull/${n}`]) {
        file([entry(id, { rows: [part({ proof: 'https://example.invalid/tide' }), part({ proof })] })]);
        now += 24 * 60 * 60_000; await review.run('full');
        expect(get(id).state, `${seen} ${proof}`).not.toBe('done');
      }
    }
    file([entry(id, { rows: [part({ proof: 'https://example.invalid/tide', at: new Date(now - 60_000).toISOString() }), part({ proof: 'telegram:42/77', at: new Date(now - 60_000).toISOString() })] })]);
    await night();
    expect(get(id).state).toBe('done');
  });

  it('a change that GitHub does not show closes nothing and reopens nothing', async () => {
    const id = await ask(3, 'Show the tide on the tile');
    file([entry(id)]);
    githubDown = true;
    await review.run('full');
    expect(get(id).state).not.toBe('done');
    githubDown = false; await night();
    expect(get(id).state).toBe('done');
    githubDown = true; await night();
    expect(get(id).state).toBe('done');
  });

  it('what a proof closed already stays closed; after a new word of the person the landed screen is no proof any more', async () => {
    const id = await ask(3, 'Show the tide on the tile');
    file([entry(id)]);
    await review.run('full');
    expect(get(id).state).toBe('done');
    changedFiles = ['dashboard/console/tile.js'];
    file([entry(id, { rows: [part({ proof: '#4322' })] })]);
    await night();
    expect(get(id).state).toBe('done');
    intake.receipt(row(9, 'The tide is still not right')); await intake.queue.drain();
    now += 24 * 60 * 60_000;
    file([entry(id, { rows: [part({ proof: '#4322' })] })]);
    await review.run('full');
    expect(get(id).state).not.toBe('done');
  });

  it('the judge can not close a request by the release of a screen alone, nor with a fitting document beside it', async () => {
    const id = await askAndMerge();
    compareStatus = 'ahead'; changedFiles = ['dashboard/console/devices.js'];
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['release-pr4321'], expectedHours: 24, reason: 'live' });
    await review.run('full');
    expect(get(id).state).not.toBe('done');
    expect(get(id).evidence.find((e) => e.readId === 'not-used-yet')?.summary).toBe('landed, but no use of it is named yet: #4321');
    // It is live, so the person never reads "not live yet": not from the judge, and not when the judge is away.
    expect(get(id).state).toBe('in-progress');
    filed = [{ id: 'doc-tide', title: 'Devices page', createdAt: new Date(now).toISOString() }];
    await night();
    filed = [];
    expect(get(id).state).toBe('in-progress');
  });

  it('shows the reply for an unused screen without offering completion for a work request', async () => {
    const id = await askAndMerge();
    compareStatus = 'ahead'; changedFiles = ['dashboard/console/devices.js'];
    await review.run('full');
    expect(get(id).evidence.some((e) => e.readId === 'reply')).toBe(true);
    expect(judged[0]).toContain('Allowed states (choose one of these only): open, in-progress.');
    expect(store.get(`st-${id}`, false)).toMatchObject({ state: 'in-progress', fallback: false });
  });

  it('an answered question beside the released screen leaves the judge its choice', async () => {
    const id = await askAndMerge('Is the Phones page called Devices now?');
    compareStatus = 'ahead'; changedFiles = ['dashboard/console/devices.js'];
    stateAnswer = () => JSON.stringify({ state: 'done', cite: ['reply'], expectedHours: 24, reason: 'answered' });
    await review.run('full');
    expect(get(id).state).toBe('done');
  });

  it('a released screen nobody has used is in progress, never "not live yet", also when the judge says so', async () => {
    const id = await askAndMerge();
    compareStatus = 'ahead'; changedFiles = ['dashboard/console/devices.js'];
    stateAnswer = () => JSON.stringify({ state: 'landed-not-live', cite: [], expectedHours: 24, reason: 'merged' });
    await review.run('full');
    expect(get(id).state).toBe('in-progress');
    compareStatus = 'behind';
    await night();
    expect(get(id).state).toBe('landed-not-live');
  });

  it('stays open when a part is unfinished, a proof is older than the last word or from the future or opens nothing, or the reader did the work', async () => {
    const id = await ask(3, 'Show the tide on the tile');
    const old = new Date(now - 48 * 60 * 60_000).toISOString();
    for (const over of [{ rows: [part(), part({ finished: false })] }, { rows: [part(), part({ at: old })] }, { rows: [part({ at: 'soon' })] }, { rows: [part({ at: '2027-12-02T18:00:00.000Z' })] }, { rows: [part({ proof: 'our own record' })] },
      { rows: [] }, { rows: undefined }, { reader: 'Echo-Tiles ' }, { reader: '' }, { worker: undefined }, { verdict: 'fine' }]) {
      file([entry(id, over)]);
      await night();
      expect(get(id).state, JSON.stringify(over)).not.toBe('done');
      expect(get(id).evidence.some((e) => e.readId === 'checked-proof')).toBe(false);
    }
  });

  it('a missing, broken or switched-off file closes nothing and reopens nothing; an entry taken out reopens the request with its old date', async () => {
    const closed = await ask(3, 'Show the tide on the tile');
    const createdAt = get(closed).createdAt;
    file([entry(closed)]);
    await review.run('full');
    const open = await ask(4, 'Paint the harbour wall');
    for (const content of [null, '{"requests":[', '[]', JSON.stringify({ on: false, requests: [entry(open)] })]) {
      checkedFile = content;
      await night();
      expect([get(closed).state, get(open).state === 'done'], String(content)).toEqual(['done', false]);
    }
    file([]);
    await night();
    expect(isOpen(get(closed))).toBe(true);
    expect(get(closed).createdAt).toBe(createdAt);
  });

  it('a later word of the person opens it again, whatever the file says', async () => {
    const id = await ask(3, 'Show the tide on the tile');
    file([entry(id)]);
    await review.run('full');
    now += 2 * 60 * 60_000;
    intake.receipt(row(5, 'The tide is still not right')); await intake.queue.drain();
    expect(get(id).challengedAt).not.toBeNull();
    checkedFile = null;
    await night();
    expect(get(id).state).not.toBe('done');
    file([entry(id, { rows: [part({ at: '2026-12-02T18:01:00.000Z' })] })]);
    await night();
    expect(get(id).state).not.toBe('done');
  });

  it('a word of the person that was read late reopens it although the file can\'t be read', async () => {
    const id = await ask(3, 'Show the tide on the tile');
    file([entry(id)]);
    await review.run('full');
    checkedFile = null;
    await night();
    expect(get(id).state).toBe('done');
    // Written before the check, read after it.
    const late = store.fold(false).receipts.find((r) => r.nativeId === '3')!;
    store.put({ ...late, sourceKey: `${late.sourceKey}9`, nativeId: '39', at: new Date(Date.parse(late.at) + 60_000).toISOString(), asks: [{ ...late.asks[0], kind: 'more-of', requestId: undefined, targetId: id }] } as never);
    await night();
    expect(get(id).sources).toHaveLength(2);
    expect(get(id).state).not.toBe('done');
  });

  it('a request merged into it, or a promise of further work after the proof, needs a proof of its own', async () => {
    const first = await ask(3, 'Show the battery level');
    file([entry(first)]);
    await review.run('full');
    expect(get(first).state).toBe('done');
    const second = await ask(4, 'Print the harbour map');
    store.put({ t: 'merge', fromId: second, intoId: first, at: new Date(now).toISOString(), reason: 'same' });
    await night();
    expect(get(first).aliases).toContain(second);
    expect(get(first).state).not.toBe('done');
    file([entry(first), entry(second)]);
    await night();
    expect(get(first).state).toBe('done');
    const reply = { t: 'reply', provider: 'telegram', textHash: 'h', attempts: 1, sourceKey: 'telegram:m1:42:40', conversationKey: 'telegram:42', nativeId: '40', at: new Date(now).toISOString(), status: 'judged', promises: [{ requestId: first, dueAt: null, claim: false }] };
    store.put(reply as never);
    await night();
    expect(get(first).promises).toHaveLength(1);
    expect(get(first).state).not.toBe('done');
  });

  it('a lasting rule leaves the open requests and is never done; taken out of the file it is open again', async () => {
    const id = await ask(3, 'Always show the tide in feet');
    file([entry(id, { verdict: 'lasting-rule', rows: [] })]);
    await review.run('full');
    expect(get(id).state).toBe('standing-rule');
    await night(); await night(); await night(); await night();
    expect(get(id).state).toBe('standing-rule');
    file([]);
    await night();
    expect(isOpen(get(id))).toBe(true);
  });

  /** Files each entry in turn: the request stays open under every one of them. */
  const staysOpen = async (id: string, entries: object[]): Promise<void> => {
    for (const over of entries) {
      file([entry(id, over)]);
      await night();
      expect(isOpen(get(id)), JSON.stringify(over)).toBe(true);
      expect(get(id).evidence.some((e) => e.readId === 'checked-proof')).toBe(false);
    }
  };

  it('a request that a later message of the person replaced is over, counted on its own, and never done', async () => {
    await ask(2, 'Paint the harbour wall');
    const id = await ask(3, 'Show the tide on the tile');
    await ask(4, 'Show the tide on the watch, not on the tile');
    const foreign = store.fold(false).receipts.find((r) => r.nativeId === '4')!;
    store.put({ ...foreign, sourceKey: `${foreign.sourceKey}0`, nativeId: '40', requester: 'guest-p', asks: [] } as never);
    const by = (proof: string, over: object = {}) => ({ verdict: 'replaced', rows: [{ proof }], ...over });
    await staysOpen(id, [by('2'), by('3'), by('40'), by('99'), by('#4'), by('telegram:7/4'), by(''), { verdict: 'replaced', rows: [] }, by('4', { reader: 'echo-tiles' })]);
    judged = [];
    file([entry(id, by('telegram:42/4'))]);
    await night();
    expect(get(id)).toMatchObject({ state: 'over', confirmedAt: null, rankReason: "replaced by the person's later message telegram:42/4, checked by echo-harbour on 2026-12-02" });
    expect(isOpen(get(id))).toBe(false);
    // The person sees it on that day, not as finished.
    expect(summaries.at(-1)).toMatch(/off the list since today\nIs one of these wrong\?.*\n- .*replaced by your later message telegram:42\/4, checked by echo-harbour/);
    expect(summaries.at(-1)).not.toContain('Closed today by a proof');
    expect(review.counts(store.fold(false))).toMatchObject({ over: 1, done: 0, standingRules: 0, withdrawn: 0 });
    for (let i = 0; i < 4; i++) await night();
    expect(get(id).state).toBe('over');
    expect(summaries.at(-1)).not.toContain('off the list since today');
    // A word of theirs after that message opens it, although the entry still stands.
    now += 60_000;
    const last = store.fold(false).receipts.find((r) => r.nativeId === '3')!;
    store.put({ ...last, sourceKey: `${last.sourceKey}9`, nativeId: '39', at: new Date(now).toISOString(), asks: [{ ...last.asks[0], kind: 'challenges-done', requestId: undefined, targetId: id }] } as never);
    expect(isOpen(get(id))).toBe(true);
    await night();
    expect(isOpen(get(id))).toBe(true);
  });

  it('a request whose moment has passed is over only with the reason, looked at after the last word', async () => {
    // A screen that landed for it and that nobody has used yet keeps it open as work, not when its moment has passed.
    const id = await askAndMerge('Light the harbour tonight');
    compareStatus = 'ahead'; changedFiles = ['dashboard/console/harbour.js'];
    const gone = (row: object, over: object = {}) => ({ verdict: 'moment-passed', rows: [{ why: 'that night is over', at: new Date(now + 23 * 60 * 60_000).toISOString(), ...row }], ...over });
    await staysOpen(id, [gone({ why: undefined }), gone({ why: 'old' }), gone({ at: '2026-01-01T00:00:00.000Z' }), gone({ at: '2027-12-02T18:00:00.000Z' }), gone({}, { rows: [] }), gone({}, { worker: 'echo-harbour' })]);
    file([entry(id, gone({}))]);
    await night();
    expect(get(id)).toMatchObject({ state: 'over', rankReason: 'not finished, its moment has passed: that night is over; checked by echo-harbour on 2026-12-02' });
    file([]);
    await night();
    expect(isOpen(get(id))).toBe(true);
  });
});

describe('stuck notice identity', () => {
  async function fixture() {
    const id = await askAndMerge('Update the garden list');
    const fold = store.fold(false);
    const req = fold.requests.get(id)!;
    req.ownerSession = 'echo-devices';
    req.state = 'in-progress';
    req.lastOutcomeChangeAt = null;
    req.promises = [{ replySourceKey: 'sample', at: new Date(now - 5000).toISOString(), dueAt: null, claim: true, commitment: null }];
    const next = () => { fold.episodes = store.fold(false).episodes; return review.route(fold, false); };
    return { id, req, fold, next };
  }

  it('keeps one claim notice across evidence changes and retries the same pending episode', async () => {
    const { req, next } = await fixture();
    accept = false;
    expect(await next()).toBe(1);
    accept = true;
    req.lastOutcomeChangeAt = new Date(now).toISOString();
    expect(await next()).toBe(0);
    expect(sent.map(x => x.ep)).toEqual([sent[0].ep, sent[0].ep]);
    expect(await next()).toBe(0);
    expect(sent).toHaveLength(2);
  });

  it('waits for a dated promise, reports each new missed promise once and keeps the evidence safeguard', async () => {
    const { req, next, fold } = await fixture();
    const promise = { ...req.promises[0], claim: false, dueAt: new Date(now + 1000).toISOString() };
    req.promises.push(promise);
    expect(await next()).toBe(0);
    now += 1000;
    expect(await next()).toBe(1);
    expect(await next()).toBe(0);
    req.state = 'stalled';
    fold.episodes = store.fold(false).episodes;
    expect(await review.route(fold, true)).toBe(0);
    req.promises.push({ ...promise, at: new Date(now).toISOString(), dueAt: new Date(now + 1000).toISOString() });
    now += 1000;
    expect(await next()).toBe(1);
    expect(await next()).toBe(0);
    req.lastOutcomeChangeAt = new Date(now).toISOString();
    req.state = 'in-progress';
    req.promises = req.promises.filter(p => !p.claim);
    expect(review.stuck(fold, false)).toEqual([]);
  });

  it('waits only for a fresh pending commitment with the exact machine, id and a future date', async () => {
    const { req, next, fold } = await fixture();
    req.link.commitment = 'm1/CMT-7';
    const c = { originMachineId: 'm1', id: 'CMT-7', status: 'pending', createdAt: req.createdAt, agentResponse: 'I will check.' };
    const future = new Date(now + 1000).toISOString();
    for (const field of ['hardDeadlineAt', 'nextUpdateDueAt', 'checkInAt']) {
      promised = [{ ...c, [field]: future }];
      expect(review.stuck(fold, false)).toHaveLength(0);
    }
    const stale = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s, commitments: () => ({ rows: promised, fresh: false }) });
    expect(stale.stuck(fold, false)).toHaveLength(1);
    for (const row of [c, { ...c, status: 'delivered', checkInAt: future }, { ...c, originMachineId: 'm2', checkInAt: future }]) {
      promised = [row];
      expect(review.stuck(fold, false)).toHaveLength(1);
    }
    promised = [{ ...c, checkInAt: future }];
    expect(await next()).toBe(0);
    now += 1000;
    expect(await next()).toBe(1);
    expect(await next()).toBe(0);
  });

  it('replaces an old key without a reason once and reports a later claim separately', async () => {
    const { req, id, next } = await fixture();
    const at = new Date(now).toISOString();
    store.put({ t: 'episode', episodeId: 'ue-existing', session: 'echo-devices', requestIds: [id + '@never'], status: 'accepted', attempts: 1, createdAt: at, updatedAt: at, handoffId: null });
    req.lastOutcomeChangeAt = at;
    expect(await next()).toBe(1);
    expect(await next()).toBe(0);
    req.promises.push({ ...req.promises[0], at: new Date(now + 1000).toISOString() });
    now += 1000;
    expect(await next()).toBe(1);
    expect(await next()).toBe(0);
  });

  it('hands off only the unchanged finding after twenty hours, even when the evidence moved', async () => {
    const { id, req, fold } = await fixture();
    const second = { ...req, id: 'ir-aaaaaaaaaaaa' };
    fold.requests.set(second.id, second);
    expect(await review.route(fold, false)).toBe(2);
    fold.episodes = store.fold(false).episodes;
    second.state = 'done';
    now += 21 * 3600000;
    req.lastOutcomeChangeAt = new Date(now).toISOString();
    const handed: string[][] = [];
    const later = new IntentReview({ ...(review as unknown as { s: ReviewSeams }).s, momentumHandoff: async x => { handed.push(x.requestIds); return 'h1'; } });
    expect(await later.route(fold, true)).toBe(0);
    expect(handed).toEqual([[id]]);
  });
});
