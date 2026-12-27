/**
 * The fixer with `source: own-faults` over the real stores (docs/specs/feedback-triage-and-execution.md §4): a fault the
 * server's own code reported is worked on from recorded facts alone, and only while its frozen evidence holds.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DegradationReporter } from '../../../src/monitoring/DegradationReporter.js';
import { EVIDENCE_FILE } from '../../../src/feedback-factory/execute/executePolicy.js';
import { FEEDBACK_REVIEW_PASS_PREFIX, type ReviewerOutcome } from '../../../src/feedback-factory/execute/independentReview.js';
import { HEAD_SHA, createExecHarness, defaultRun, finishSessions, type ExecHarness } from '../../fixtures/feedbackExecuteHarness.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const FILE = 'src/feedback-factory/execute/FeedbackExecutorService.ts';
const FN = 'noteRerouteSaturated';
const NAME = 'FeedbackExecutor.rerouteCapacity';
const FOREIGN = 'Quillonby';
const PASS = (): ReviewerOutcome[] => [
  { family: 'codex-cli', model: 'gpt-6-astra', status: 'ok', verdict: 'CLEAN', crossFamily: true, reason: null, body: 'Verdict: CLEAN' },
  { family: 'claude-code', model: 'claude-opus-5-6', status: 'ok', verdict: 'CLEAN', crossFamily: false, reason: null, body: 'Verdict: CLEAN' },
];

describe('a fault of our own code as work for the fixer', () => {
  let h: ExecHarness;
  let version: string;

  /** The real code path of a real fault: a full lane reported by the fixer itself. */
  const reportedByRealCode = () => {
    const service = h.exec as unknown as { rerouteSaturatedTicks: number; noteRerouteSaturated(): void };
    service.rerouteSaturatedTicks = 0;
    for (let i = 0; i < 20; i++) service.noteRerouteSaturated();
  };
  const twice = () => { reportedByRealCode(); h.now.value += HOUR; reportedByRealCode(); };
  const item = () => h.store.all().find((row) => row.clusterId.startsWith('own-fault-'));
  const attempt = () => h.execStore.latestFor(item()!.initiativeId)!;
  const status = () => h.exec.summary().ownFaults as { source: string; why: string; counts: Record<string, number> };
  const builds = () => h.sessions.spawned.filter((s) => !s.trusted && !s.name.startsWith('feedback-canary-'));
  const alter = () => {
    const key = `exec:own-fault:${attempt().attemptId}`;
    const kept = h.store.metaJson<{ body: string; sum: string }>(key)!;
    h.store.setMeta(key, JSON.stringify({ ...kept, body: kept.body.replace(FN, 'noteSomethingElse') }));
  };
  /** The independent review runs in the tick that opens the pull request; a missing reviewer is asked again a day later. */
  const toPrOpen = async (reviewers: ReviewerOutcome[] | null, passed = reviewers !== null) => {
    h.review.outcomes = reviewers;
    twice();
    h.fixWith({ 'src/thing.ts': 'export const thing = 2;\n', 'tests/fix.test.ts': "import { it } from 'vitest';\nit('fixes it', () => {});\n" }, { notes: `${FOREIGN} in a note` });
    await h.exec.tick(); finishSessions(h); h.now.value += 60_000; await h.exec.tick();
    expect(attempt().state).toBe(passed ? 'merge-armed' : 'pr-open');
  };

  beforeEach(async () => {
    h = await createExecHarness({ own: true });
    h.cfg.source = 'own-faults';
    version = '1.2.3';
    h.fileOnMain.fn = (file) => ({ text: file === FILE ? `private ${FN}() { feature: '${NAME}' }` : '', unchanged: true });
    DegradationReporter.getInstance().setOwnFaultSink((fault) => { h.ownFaults.record({ ...fault, version }); });
  });
  afterEach(() => { DegradationReporter.getInstance().setOwnFaultSink?.(null); h?.cleanup(); });

  it('is started from facts alone: evidence, prompt, review and pull request hold no foreign word, no time and no count', async () => {
    // A sorted report with the very same name stands beside it.
    await h.workItem('c1');
    h.reports.get('c1')![0].title = NAME;
    h.reports.get('c1')![0].description = `${FOREIGN} wrote this`;
    const sorted = h.calls.length;
    await toPrOpen(PASS());
    const [build] = builds();
    expect(builds()).toHaveLength(1);
    expect(build.prompt).toContain(FILE); expect(build.prompt).toContain(FN); expect(build.prompt).toContain(NAME);
    expect(h.review.calls).toHaveLength(1);
    expect(h.review.calls[0]).toContain(FN);
    const pr = h.repo.createdBodies[0];
    expect(pr).toContain(`\`${FN}\` in \`${FILE}\``);
    expect(pr).toContain('merges only after the repository owner approves this exact version or the independent reviewers pass it');
    expect(pr).not.toContain(NAME); expect(pr).not.toContain('1.2.3'); expect(pr).not.toContain('Session notes');
    expect(h.pushes[0].message).toMatch(new RegExp(`^fix\\(feedback\\): fault reported by ${FN} in `));
    const seen = new Date(item()!.firstSeenAt).toISOString().slice(0, 13);
    for (const text of [build.prompt, h.review.calls[0], pr, h.pushes[0].message]) { expect(text).not.toContain(FOREIGN); expect(text).not.toContain(seen); expect(text).not.toContain(String(item()!.firstSeenAt)); }
    expect(h.merges).toEqual([{ pr: 100, sha: HEAD_SHA }]);
    // The sorter was not asked, and neither its queue nor its figures know the item.
    expect(h.calls).toHaveLength(sorted);
    expect(h.service.queue().map((i) => i.clusterId)).toEqual(['c1']);
    expect(h.service.summary()).toMatchObject({ counts: { work: 1 } });
  });

  it('its release note says where the fault came from, only for an own fault, and never claims a review', async () => {
    const { executorReleaseFragment } = await import('../../../src/feedback-factory/execute/publishEvidence.js');
    const note = (initiativeId: string) => executorReleaseFragment({ entries: [{ path: 'src/thing.ts' }] as never, branch: 'feedback/made-a1', attemptId: 'a', initiativeId, kind: 'fix', at: new Date(0) })!.content;
    expect(note('feedback-own-fault-0123')).toContain("a fault Instar's own server reported in its own code");
    expect(note('feedback-own-fault-0123')).not.toMatch(/feedback channel|another Instar agent/);
    expect(note('feedback-c1')).toContain("a problem reported through Instar's feedback channel");
    // The owner's approval merges without that review, so the note, written before, must not claim it.
    for (const id of ['feedback-own-fault-0123', 'feedback-c1']) {
      expect(note(id)).not.toMatch(/independent|reviewers/);
      expect(note(id)).toContain('a test that failed before the fix and passes after it');
    }
  });

  it('the evidence file holds the recorded facts and nothing else', async () => {
    twice();
    await h.exec.tick();
    const evidence = JSON.parse(fs.readFileSync(path.join(h.exec.attemptPaths(attempt()).workspace, EVIDENCE_FILE), 'utf8')) as Record<string, unknown>;
    expect(evidence).toEqual({ note: expect.any(String), file: FILE, function: FN, errorCode: 'none', faultName: NAME, version: '1.2.3' });
  });

  it('with a limit of zero nothing is started or made, and the status says why', async () => {
    h.cfg.maxStartsPerDay = 0;
    await h.exec.tick();
    expect(status().why).toBe('No fault of our own code is on record in the past 30 days.');
    twice();
    await h.exec.tick();
    expect([item(), builds(), h.execStore.all(), h.tracker.list()]).toEqual([undefined, [], [], []]);
    expect(status()).toMatchObject({ source: 'own-faults', why: '1 on record: 1 may be taken.' });
  });

  it('waits after one sighting, after a day, when the file changed, and when it cannot be compared', async () => {
    const waits = async (why: string) => { await h.exec.tick(); expect(status().why).toBe(`1 on record: ${why}.`); expect(item()).toBeUndefined(); };
    reportedByRealCode();
    await waits('1 seen in one hour only');
    h.now.value += HOUR; reportedByRealCode();
    h.fileOnMain.fn = () => ({ text: FN, unchanged: false });
    await waits('1 the named file has changed since');
    h.fileOnMain.fn = () => null;
    await waits('1 could not be compared with main');
    h.fileOnMain.fn = () => ({ text: FN, unchanged: true });
    h.now.value += DAY + 1;
    await waits('1 not seen in the past day');
  });

  it('each source starts only its own work', async () => {
    const report = await h.workItem('c1');
    await h.exec.tick();
    expect(h.execStore.all()).toEqual([]);
    twice();
    h.cfg.source = 'reports';
    await h.exec.tick();
    expect(h.execStore.all().map((row) => row.initiativeId)).toEqual([report]);
    expect(item()).toBeUndefined();
  });

  it('seen again during the independent review: the attempt goes on with the evidence it was started on', async () => {
    await toPrOpen(null);
    const kept = h.store.meta(`exec:own-fault:${attempt().attemptId}`);
    version = '1.2.4';
    for (let i = 0; i < 3; i++) { h.now.value += 9 * HOUR; reportedByRealCode(); }
    h.review.outcomes = PASS();
    await h.exec.tick();
    expect(attempt()).toMatchObject({ attempt: 1, state: 'merge-armed', reviewVerdict: 'pass' });
    expect(h.store.meta(`exec:own-fault:${attempt().attemptId}`)).toBe(kept);
    expect(h.store.all().filter((row) => row.clusterId.startsWith('own-fault-'))).toHaveLength(1);
  });

  it('frozen evidence altered before the independent review: no reviewer is asked, the attempt stops and the item is held', async () => {
    await toPrOpen(null);
    const asked = h.review.calls.length;
    alter();
    h.review.outcomes = PASS();
    h.now.value += 25 * HOUR;
    await h.exec.tick();
    expect([h.review.calls.length, h.merges]).toEqual([asked, []]);
    expect(h.disarmed).toContain(100);
    expect(attempt()).toMatchObject({ state: 'stopped', reason: 'origin-unproven' });
    expect(item()).toMatchObject({ state: 'hold', reason: 'origin-unproven' });
    twice();
    await h.exec.tick();
    expect(attempt().attempt).toBe(1);
  });

  it.each(['the owner approves', 'the reviewers have passed it', 'it is altered while the reviewers read', 'the merge is ordered already'])('altered evidence never merges: %s', async (when) => {
    await toPrOpen(when === 'the merge is ordered already' ? PASS() : null);
    const before = h.merges.length;
    if (when !== 'the merge is ordered already') h.now.value += 25 * HOUR;
    if (when === 'the owner approves') h.reviews.set(100, [{ login: 'Owner', state: 'APPROVED', commitId: HEAD_SHA, submittedAt: '2026-10-07T01:00:00Z' }]);
    if (when === 'the reviewers have passed it') h.execStore.patch(h.ownerEpoch.value, attempt().attemptId, { reviewSha: HEAD_SHA, reviewVerdict: 'pass', reviewReason: `${FEEDBACK_REVIEW_PASS_PREFIX}made` });
    if (when === 'it is altered while the reviewers read') { h.review.outcomes = PASS(); h.review.during = alter; } else alter();
    await h.exec.tick();
    expect(h.merges).toHaveLength(before);
    expect(h.disarmed).toContain(100);
    expect(attempt()).toMatchObject({ state: 'stopped', reason: 'origin-unproven' });
    expect(item()).toMatchObject({ state: 'hold', reason: 'origin-unproven' });
  });

  it('a failed review leaves a fixed comment without a word of the reviewers', async () => {
    await toPrOpen([{ ...PASS()[0], verdict: 'SERIOUS ISSUES', body: `${NAME} ${FOREIGN} in the test\nVerdict: SERIOUS ISSUES` }, PASS()[1]], false);
    expect(h.comments).toHaveLength(1);
    expect(h.comments[0].body).toMatch(/^The independent review did not pass\./);
    for (const word of [NAME, FOREIGN, 'codex-cli', 'serious']) expect(h.comments[0].body).not.toContain(word);
  });

  it('is built from the revision its file was compared on, also when main moves in between', async () => {
    twice();
    let asked = 0;
    h.baseSha.fn = () => (++asked).toString().repeat(40);
    const comparedOn: string[] = [];
    h.fileOnMain.fn = (_file, _version, base) => { comparedOn.push(base); return { text: FN, unchanged: true }; };
    await h.exec.tick();
    expect(comparedOn).toEqual(['1'.repeat(40)]);
    expect(attempt()).toMatchObject({ state: 'running', baseSha: '1'.repeat(40) });
  });

  it('frozen evidence altered before the session starts, or before the pull request: nothing is started or published', async () => {
    twice();
    h.runScript.fn = (cmd) => { alter(); h.runScript.fn = () => null; return defaultRun(cmd); };
    await h.exec.tick();
    expect(builds()).toEqual([]);
    expect(attempt()).toMatchObject({ state: 'stopped', reason: 'origin-unproven' });
    h.exec.release(item()!.initiativeId);
    h.fixWith({ 'src/thing.ts': 'export const thing = 2;\n', 'tests/fix.test.ts': "import { it } from 'vitest';\nit('fixes it', () => {});\n" });
    h.now.value += HOUR; reportedByRealCode();
    await h.exec.tick();
    expect(attempt()).toMatchObject({ attempt: 2, state: 'running' });
    alter();
    finishSessions(h); h.now.value += 60_000;
    await h.exec.tick();
    expect(h.pushes).toEqual([]);
    expect(attempt()).toMatchObject({ attempt: 2, state: 'stopped', reason: 'origin-unproven' });
    expect(item()).toMatchObject({ state: 'hold' });
  });

  const elsewhere = () => h.ownFaults.record({ stack: `Error\n    at Made.load (file://${new URL('../../../', import.meta.url).pathname}src/core/Config.ts:1:1)`, code: null, name: 'Made', version });
  it('one kind of fault at a time; an item somebody paused or closed is left alone', async () => {
    twice();
    elsewhere();
    h.now.value -= HOUR;
    elsewhere();
    h.now.value += HOUR;
    h.fileOnMain.fn = () => ({ text: `${FN} load`, unchanged: true });
    await h.exec.tick(); await h.exec.tick();
    expect(status().why).toBe('2 on record: 2 behind the one in work or waiting for its release.');
    expect(h.execStore.all()).toHaveLength(1);
    // The first attempt ends without a result and could be tried again; its item is paused, so the other one is next.
    const [first] = h.execStore.all();
    await h.tracker.update(first.initiativeId, { status: 'paused' });
    finishSessions(h);
    await h.exec.tick();
    expect(h.execStore.all().map((row) => [row.initiativeId === first.initiativeId, row.attempt, row.state])).toEqual([[true, 1, 'failed'], [false, 1, 'running']]);
    await h.exec.tick();
    expect(status().why).toBe('2 on record: 1 left to a person (held, paused or closed); 1 behind the one in work or waiting for its release.');
  });

  it('two attempts closed after failed reviews hold the item; a release starts afresh instead of holding it again', async () => {
    twice();
    for (const n of [1, 2]) {
      await h.exec.tick();
      expect(attempt()).toMatchObject({ attempt: n, state: 'running' });
      h.execStore.patch(h.ownerEpoch.value, attempt().attemptId, { state: 'stopped', reason: 'review-failed-closed', leaseExpiresAt: null });
    }
    await h.exec.tick();
    expect(item()).toMatchObject({ state: 'hold', reason: 'review-failed-twice' });
    expect(status().why).toContain('1 left to a person (held, paused or closed)');
    h.now.value += 1;
    h.exec.release(item()!.initiativeId);
    await h.exec.tick();
    expect(item()).toMatchObject({ state: 'work' });
    expect(attempt()).toMatchObject({ attempt: 3, state: 'running' });
  });

  it('seen again by a version that holds the repair: held for a person, never sorted; released, it may start again', async () => {
    await toPrOpen(null);
    h.prs.get(100)!.mergedAt = new Date(h.now.value).toISOString(); h.prs.get(100)!.mergeCommit = 'd'.repeat(40);
    h.reviews.set(100, [{ login: 'Owner', state: 'APPROVED', commitId: HEAD_SHA, submittedAt: '2026-10-07T01:00:00Z' }]);
    await h.exec.tick(); await h.exec.tick();
    h.release.value = { tag: 'v1.3.0', taggedAt: h.now.value };
    h.now.value += 2 * HOUR; reportedByRealCode(); // still the old version
    await h.exec.tick();
    expect(attempt()).toMatchObject({ state: 'merged', verifyState: 'pending-quiet-days' });
    version = '1.3.0';
    h.now.value += HOUR; reportedByRealCode();
    await h.exec.tick();
    expect(item()).toMatchObject({ state: 'hold', reason: 'seen-again-after-release' });
    const sorted = h.calls.length;
    h.now.value += 40 * DAY;
    await h.service.tick();
    expect([h.calls.length, item()!.state]).toEqual([sorted, 'hold']);
    twice();
    h.exec.release(item()!.initiativeId);
    expect(item()).toMatchObject({ state: 'work' });
    h.sessions.behavior.fn = () => {};
    await h.exec.tick();
    expect(attempt()).toMatchObject({ attempt: 2, state: 'running' });
  });
});
