/**
 * A fix that starts from a report its owner sent with a yes (docs/specs/feedback-triage-and-execution.md §4): its words
 * reach the locked session alone, leave with it, and never stand in anything public. Every report here is invented.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createExecHarness, finishSessions, type ExecHarness } from '../../fixtures/feedbackExecuteHarness.js';

const HEX = '0123456789abcdef01234567';
const GROUP = `cluster_agreed_${HEX}`;
const TITLE = 'The blue lamp zorbifies';
const TEXT = 'Whenever my neighbour Quillfeather waters the plants the blue lamp goes dark for nine minutes.';
const WORDS = /zorbif|quillfeather|waters the plants/i;
const FIX = { 'src/thing.ts': 'export const thing = 2;\n', 'tests/fix.test.ts': "import { it } from 'vitest';\nit('fixes it', () => {});\n" };

describe('a fix from a report sent with a yes', () => {
  let h: ExecHarness;
  let id: string;
  const attempt = () => h.execStore.latestFor(id) ?? ({} as NonNullable<ReturnType<ExecHarness['execStore']['latestFor']>>);
  const builds = () => h.sessions.spawned.filter((s) => !s.trusted && !s.name.startsWith('feedback-canary-'));
  const takeBack = () => { h.agreed.clear(); };
  /** Every file under the agent's home and Claude's home that holds a word of the report. */
  const filesWithWords = () => [h.agentHome, h.sessions.claudeHome].flatMap((root) => (fs.existsSync(root) ? fs.readdirSync(root, { recursive: true, encoding: 'utf8' }) : [])
    .map((rel) => path.join(root, rel)).filter((f) => fs.lstatSync(f).isFile() && WORDS.test(fs.readFileSync(f, 'utf8'))));
  const settled = async () => { const { attemptTrashSettled } = await import('../../../src/feedback-factory/execute/attemptFs.js'); await attemptTrashSettled(); };
  const toPrOpen = async () => {
    h.fixWith(FIX, { notes: `${TEXT} is what it was` });
    await h.exec.tick(); finishSessions(h); h.now.value += 60_000; await h.exec.tick();
  };

  beforeEach(async () => {
    h = await createExecHarness({ reportsChecked: false });
    h.agreed.set(`agreed_${HEX}`, { title: TITLE, text: TEXT, receivedAt: '2026-09-01T00:00:00Z' });
    id = await h.workItem(GROUP);
  });
  afterEach(() => h.cleanup());

  it('gives the words to the locked session alone, in its evidence file', async () => {
    let evidence = '';
    h.sessions.behavior.fn = (workspace) => { evidence = fs.readFileSync(path.join(workspace, '.feedback-evidence.json'), 'utf8'); };
    await h.exec.tick();
    expect(attempt().state).toBe('running');
    expect(evidence).toContain(TEXT);
    expect(builds()[0].prompt).not.toMatch(WORDS);
    expect(builds()[0].prompt).toContain('take over none of its sentences');
  });

  it('goes on when this computer renewed its hold on the queue during the start', async () => {
    const head = h.baseSha.fn;
    h.baseSha.fn = () => { h.execStore.fenced(2, () => undefined); h.epoch.value = 2; return head(); };
    await h.exec.tick();
    expect(attempt()).toMatchObject({ state: 'running', ownerEpoch: 2 });
  });

  it('starts only the agreed report when another one waits beside it', async () => {
    const other = await h.workItem('c-old');
    await h.exec.tick(); await h.exec.tick();
    expect(h.execStore.attemptsFor(other)).toEqual([]);
    expect(builds()).toHaveLength(1);
  });

  it('opens a draft whose public text is fixed, and leaves no file with a word of the report', async () => {
    h.review.outcomes = [];
    await toPrOpen();
    expect(attempt()).toMatchObject({ state: 'pr-open', prNumber: expect.any(Number) });
    expect([...h.prs.values()][0].labels).toEqual([]);
    expect(JSON.stringify([h.repo.createdBodies, h.pushes, h.review.calls, attempt(), h.exec.summary()])).not.toMatch(WORDS);
    expect(h.repo.createdBodies[0]).toContain('src/thing.ts');
    await settled();
    expect(filesWithWords()).toEqual([]);
    expect(h.exec.actionItems()).toEqual([]);
  });

  it('never merges it, also after both reviewers passed it', async () => {
    h.review.outcomes = [
      { family: 'codex', model: 'gpt-5.6-astra', status: 'ok', verdict: null, crossFamily: true, reason: null, body: 'Verdict: CLEAN' },
      { family: 'claude', model: 'claude-opus-5-6', status: 'ok', verdict: null, crossFamily: false, reason: null, body: 'Verdict: CLEAN' },
    ] as never;
    await toPrOpen();
    h.now.value += 60_000; await h.exec.tick();
    expect(h.review.calls.length).toBeGreaterThan(0);
    expect([h.merges, attempt().state]).toEqual([[], 'pr-open']);
  });

  it('starts nothing when the report was taken back before', async () => {
    takeBack();
    expect(await h.exec.tick()).toMatchObject({ reason: 'no-agreed-report' });
    expect(h.execStore.all()).toEqual([]);
  });

  it('stops the running session and clears everything when the report is taken back', async () => {
    await h.exec.tick();
    expect(filesWithWords().length).toBeGreaterThan(1);
    takeBack();
    await h.exec.tick();
    expect(attempt()).toMatchObject({ state: 'stopped', reason: 'withdrawn' });
    expect(h.sessions.stopped).toContain(attempt().sessionName);
    expect(h.store.get(id)).toMatchObject({ state: 'hold', reason: 'withdrawn' });
    await settled();
    expect(filesWithWords()).toEqual([]);
  });

  it('pushes nothing when the report is taken back during the last look', async () => {
    h.wordAbsent.fn = () => { takeBack(); return false; };
    h.agreed.set(`agreed_${HEX}`, { title: TITLE, text: `${TEXT} The thing fixes it.`, receivedAt: '2026-09-01T00:00:00Z' });
    await toPrOpen();
    expect([h.pushes, attempt().reason]).toEqual([[], 'withdrawn']);
  });

  it('does nothing more with an open draft when the report is taken back later', async () => {
    h.review.outcomes = [];
    await toPrOpen();
    const asked = h.review.calls.length;
    takeBack();
    h.now.value += 25 * 60 * 60_000; await h.exec.tick();
    expect(attempt()).toMatchObject({ state: 'stopped', reason: 'withdrawn' });
    expect([h.review.calls.length, h.merges, h.closed, h.comments]).toEqual([asked, [], [], []]);
  });

  it.each([['starts nothing', false], ['stops a running session', true]])('%s when the folder of agreed reports cannot be read', async (_what, running) => {
    if (running) await h.exec.tick();
    h.readAgreed.fn = () => { throw new Error('EACCES'); };
    await h.exec.tick();
    expect(h.execStore.all().map((row) => row.reason)).toEqual(running ? ['withdrawn'] : []);
  });

  it('does not publish a change that repeats the report, and keeps no copy of it', async () => {
    h.fixWith({ ...FIX, 'src/thing.ts': `// ${TEXT}\nexport const thing = 2;\n` });
    await h.exec.tick(); finishSessions(h); h.now.value += 60_000; await h.exec.tick();
    const [first, second] = h.execStore.attemptsFor(id);
    expect(first).toMatchObject({ state: 'failed', reason: 'repeats-report:six-words-in-a-row' });
    expect(h.pushes).toEqual([]);
    await settled();
    // The second try starts in the same round and has the report in its own folder and transcript; nothing is left of the first.
    expect(filesWithWords().filter((f) => !f.includes(path.basename(second.workspace)))).toEqual([]);
  });

  it('keeps no copy of a change held back for the shape of a secret', async () => {
    h.fixWith({ ...FIX, 'src/thing.ts': `export const thing = '${['ghp', 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'].join('_')}';\n` });
    await h.exec.tick(); finishSessions(h); h.now.value += 60_000; await h.exec.tick();
    expect(attempt()).toMatchObject({ state: 'held', reason: 'needs-review-secret-shape', heldChangesetRef: null });
  });

  describe('leaves no record of the session behind', () => {
    const leftOf = (n: number) => { const row = h.execStore.attemptsFor(id)[n]; return filesWithWords().filter((f) => f.includes(path.basename(row.workspace!))); };

    it('when the start breaks off before the place of the record is noted', async () => {
      h.sessions.afterStart.fn = () => { h.sessions.afterStart.fn = null; throw new Error('gone'); };
      await h.exec.tick(); await settled();
      expect(h.execStore.attemptsFor(id)[0]).toMatchObject({ state: 'failed', reason: 'prepare-failed' });
      expect(h.sessions.stopped).toContain(h.execStore.attemptsFor(id)[0].sessionName);
      expect(leftOf(0)).toEqual([]);
    });

    it('when the queue got a new owner in the middle of the start', async () => {
      h.sessions.afterStart.fn = () => { h.sessions.afterStart.fn = null; h.execStore.fenced(5, () => undefined); h.epoch.value = 5; h.canonical.value = false; };
      await h.exec.tick(); await settled();
      expect([attempt().state, h.sessions.stopped]).toEqual(['claimed', [attempt().sessionName]]);
      expect(filesWithWords()).toEqual([]);
      h.canonical.value = true;
      await h.exec.tick();
      expect(h.execStore.attemptsFor(id)[0]).toMatchObject({ state: 'stopped', reason: 'stale-epoch' });
    });

    it('when the server went down after the draft was opened, before its clean-up', async () => {
      h.review.outcomes = [];
      await toPrOpen(); await settled();
      const review = `${attempt().workspace}-review`;
      fs.mkdirSync(review, { recursive: true }); fs.writeFileSync(path.join(review, '.feedback-evidence.json'), TEXT);
      expect([attempt().state, filesWithWords().length]).toEqual(['pr-open', 1]);
      h.now.value += 60_000; await h.exec.tick(); await settled();
      expect(filesWithWords()).toEqual([]);
      expect(attempt().state).toBe('pr-open');
    });

    it('when nobody can say where the record is: such a session does not go on', async () => {
      h.sessions.afterStart.fn = () => { h.sessions.afterStart.fn = null; return 'unknown-place'; };
      await h.exec.tick(); await settled();
      const [first] = h.execStore.attemptsFor(id);
      expect(first).toMatchObject({ state: 'failed', reason: 'prepare-failed' });
      expect(h.sessions.stopped).toContain(first.sessionName);
      expect(leftOf(0)).toEqual([]);
    });

    it('when the session outlives its stop and writes again', async () => {
      await h.exec.tick();
      const records = filesWithWords().filter((f) => f.endsWith('.jsonl'));
      expect(records).toHaveLength(1);
      const [record] = records;
      h.sessions.stopWorks.value = false;
      takeBack(); await h.exec.tick(); await settled();
      const again = () => { fs.mkdirSync(path.dirname(record), { recursive: true }); fs.writeFileSync(record, TEXT); };
      again(); await h.exec.tick(); await settled();
      expect(filesWithWords()).toEqual([]);
      again(); h.sessions.stopWorks.value = true;
      await h.exec.tick(); await settled();
      expect(filesWithWords()).toEqual([]);
      expect(h.sessions.alive.has(attempt().sessionName!)).toBe(false);
    });
  });

  it('leaves a report that needs a design to a person', async () => {
    h.cleanup();
    h = await createExecHarness({ reportsChecked: false });
    h.agreed.set(`agreed_${HEX}`, { title: TITLE, text: TEXT });
    id = await h.workItem(GROUP, { needsSpec: true });
    await h.exec.tick();
    expect(h.execStore.all()).toEqual([]);
  });
});
