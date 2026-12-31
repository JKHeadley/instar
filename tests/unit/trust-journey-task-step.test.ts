/**
 * One approval for one task step (src/core/trustJourney/taskStep.ts): the machine that did not receive the approval
 * finds it, uses it once, and never asks again for the same thing.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createTrustJourneyRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { LocalFileTrustSink } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { acceptanceStatement, type Receipt } from '../../src/core/trustJourney/accountPath.js';
import { digestOf, parseTaskStep, publishSignedOnce, signerIn, type TaskStep, type TaskStepAnswer } from '../../src/core/trustJourney/taskStep.js';
import { checkCommandRBAC } from '../../src/core/MeshRpc.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OWNER = 777;
const HOUR = 3_600_000;
const PLACE = 'telegram:topic:42';
const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-step-')); dirs.push(d); return d; };
afterEach(() => { vi.useRealTimers(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/trust-journey-task-step.test.ts' }); });

const studio = { machine: 'machine-one', conversation: PLACE };
const desk = { machine: 'machine-two', conversation: PLACE };

async function rig() {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-05T08:00:00Z') });
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  const cards: Array<{ text: string; messageId: number }> = [];
  const state = { epoch: 5 as number, epochs: [] as number[], caughtUp: true, heldSince: Date.now(), holder: true, blocked: false, n: 0, sent: 0 };
  let file = path.join(dir, 'trust.jsonl');
  const mk = () => createTrustJourneyRuntime({
    stateDir: dir, configPath: path.join(dir, 'config.json'), runtimeConfig: { trustJourney: { telegramApproveTap: false } } as never, installationId: 'inst',
    sink: new LocalFileTrustSink(file), autonomyManager: null, trustRecovery: null, slack: null, slackOwnerUserId: () => null,
    adaptiveTrust: { setChangeObserver: () => {}, getTrustLevel: () => ({ level: state.blocked ? 'blocked' : 'approve-always' }) } as never,
    holdsLease: () => state.holder, leaseEpoch: () => state.epochs.shift() ?? state.epoch, leaseHeldSinceMs: () => state.heldSince, handoverCaughtUp: () => state.caughtUp,
    telegram: { getOwnerUserId: () => OWNER, sendOwnerDirect: async (text, replyTo) => {
      const messageId = 100 + state.sent++;
      if (replyTo === undefined) cards.push({ text, messageId }); // a reply ("Recording your approval now.", "Done: ...") asks nothing
      return { messageId };
    } },
  });
  const box = { rt: mk() };
  const typed = (text: string, replyTo?: number): Receipt => { const n = ++state.n; return {
    receiptId: `tg-${n}`, uniqueKey: `tg-update:${n}`, adapter: 'telegram', senderId: String(OWNER), chatId: String(OWNER), chatType: 'private', messageId: String(9000 + n),
    ...(replyTo ? { replyToMessageId: String(replyTo) } : {}), text, senderIsBot: false, forwarded: false, receivedAt: new Date().toISOString(), receivedBy: 'self' }; };
  await box.rt.ingest(typed(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'inst' })));
  const first = cards.length;
  const early = fs.readFileSync(file, 'utf8');
  const step = (over: Partial<TaskStep> = {}): TaskStep => ({ operation: 'sign-artifact', target: 'Example 2.0', inputDigest: 'a'.repeat(64), signer: 'Example Signer', account: 'example-account',
    destination: 'the release folder', taskId: 'task-1', stepId: 'sign', notAfter: '2027-01-05T20:00:00Z', ...over });
  const claim = (who = studio, over: Partial<TaskStep> = {}, recover = false) => box.rt.taskStepFor({ op: 'claim', step: step(over), recover }, who);
  const done = (approvalId: string, who = studio, over: Record<string, string> = {}) =>
    box.rt.taskStepFor({ op: 'done', approvalId, inputDigest: 'a'.repeat(64), signer: 'Example Signer', outputDigest: 'b'.repeat(64), ...over }, who);
  const asked = () => cards.slice(first);
  const yes = async () => { const c = cards.at(-1)!; await box.rt.ingest(typed(`approve ${/approve ([0-9A-Z]{6})/.exec(c.text)![1]}`, c.messageId)); };
  const approved = async () => { expect((await claim()).answer).toBe('ask'); await yes(); };
  const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
  return Object.assign(box, { state, claim, done, asked, yes, approved, later, restart: () => { box.rt = mk(); },
    /** Another machine takes over and has nothing of this step yet; arrive() brings the earlier holder's records. */
    takeover: () => {
      const old = file; const kept = fs.readFileSync(old, 'utf8');
      file = path.join(dir, `trust-${state.epoch + 1}.jsonl`); fs.writeFileSync(file, early);
      Object.assign(state, { epoch: state.epoch + 1, caughtUp: false, heldSince: Date.now() }); box.rt = mk();
      return { arrive: () => { fs.writeFileSync(file, kept + fs.readFileSync(file, 'utf8').slice(early.length)); state.caughtUp = true; box.rt = mk(); } };
    } });
}
const id = (a: TaskStepAnswer) => (a as { approvalId: string }).approvalId;

describe('one approval, two machines', () => {
  it('asks once in one plain sentence, then lets exactly one of two machines go', async () => {
    const r = await rig();
    expect((await r.claim()).answer).toBe('ask');
    expect((await r.claim(desk)).answer).toBe('ask');
    expect(r.asked()).toHaveLength(1);
    expect(r.asked()[0].text).toMatch(/ would like to release Example 2\.0 to the release folder, signed in the name of Example Signer\.\n[^]*An approval counts until January \d, \d+(:\d\d)? [AP]M\.\n/);
    expect(r.asked()[0].text).not.toContain('a'.repeat(64));
    await r.yes();
    const both = await Promise.all([r.claim(desk), r.claim(studio)]);
    expect(both.map((a) => a.answer).sort()).toEqual(['go', 'taken']);
    expect(both[1]).toMatchObject({ answer: 'taken', worker: desk, canRecover: false });
    expect(r.asked()).toHaveLength(1);
  });

  it('finds the approval under other local names and a later deadline, and keeps its own deadline', async () => {
    const r = await rig(); await r.approved();
    const a = await r.claim(desk, { taskId: 'other', stepId: 'other-step', notAfter: '2027-01-09T20:00:00Z' });
    expect(a).toMatchObject({ answer: 'go', step: { taskId: 'task-1', stepId: 'sign', notAfter: '2027-01-05T20:00:00Z' } });
    expect(r.asked()).toHaveLength(1);
  });

  it.each([['target', 'Example 2.1'], ['inputDigest', 'c'.repeat(64)], ['signer', 'Someone Else'], ['account', 'other-account'], ['destination', 'elsewhere']])('another %s is a new question', async (field, value) => {
    const r = await rig(); await r.approved();
    expect((await r.claim(desk, { [field]: value })).answer).toBe('ask');
    expect(r.asked()).toHaveLength(2);
  });

  it('another conversation does not inherit the approval', async () => {
    const r = await rig(); await r.approved();
    expect((await r.claim({ machine: 'machine-two', conversation: 'telegram:topic:43' })).answer).toBe('ask');
  });

  it('after a restart the same worker hears "yours", and nobody is asked', async () => {
    const r = await rig(); await r.approved();
    const a = await r.claim();
    r.restart();
    expect(await r.claim()).toMatchObject({ answer: 'yours', approvalId: id(a) });
    expect((await r.claim(desk)).answer).toBe('taken');
    expect(r.asked()).toHaveLength(1);
  });

  it('refuses a kind the person set to never, also after the approval', async () => {
    const r = await rig(); await r.approved();
    r.state.blocked = true;
    expect((await r.claim()).answer).toBe('refused');
  });
});

describe('who decides', () => {
  it('waits while the earlier holder\'s records are missing, while not holder, and when the holder changes during the write', async () => {
    const r = await rig(); await r.approved();
    r.state.caughtUp = false;
    expect((await r.claim()).answer).toBe('wait');
    r.state.caughtUp = true; r.state.holder = false;
    expect((await r.claim()).answer).toBe('wait');
    r.state.holder = true; r.state.epochs = [5, 6];
    expect((await r.claim()).answer).toBe('wait');
    expect((await r.claim()).answer).toBe('go');
    expect(r.asked()).toHaveLength(1);
  });

  it('a new holder without the earlier records waits and asks nothing; when they arrive, the approval counts', async () => {
    const r = await rig(); await r.approved();
    const one = r.takeover();
    expect((await r.claim(desk)).answer).toBe('wait');
    expect(r.asked()).toHaveLength(1);
    one.arrive();
    const go = await r.claim(desk);
    expect(go.answer).toBe('go');
    const two = r.takeover();
    expect((await r.done(id(go), desk)).answer).toBe('wait');
    two.arrive();
    expect(await r.done(id(go), desk)).toMatchObject({ answer: 'done', machine: 'machine-two' });
    expect(r.asked()).toHaveLength(1);
  });

  it('when those records never come, one question says so, and the earlier approval never counts again', async () => {
    const r = await rig(); await r.approved();
    const old = id(await r.claim());
    const one = r.takeover();
    r.later(2 * HOUR);
    expect((await r.claim(desk)).answer).toBe('ask');
    expect((await r.claim(studio)).answer).toBe('ask');
    expect(r.asked()).toHaveLength(2);
    expect(r.asked()[1].text).toContain('An earlier attempt may have finished');
    expect((await r.done(old)).answer).toBe('wait');
    await r.yes();
    const go = await r.claim(desk);
    expect(go.answer).toBe('go');
    one.arrive();
    expect(await r.claim(desk)).toMatchObject({ answer: 'yours', approvalId: id(go) });
    expect((await r.done(old)).answer).toBe('refused');
    expect(r.asked()).toHaveLength(2);
  });

  it('an earlier version, which knows only one-time approvals, sees the approval as used', async () => {
    const r = await rig(); await r.approved();
    const change = r.rt.store.allRequests()[0].change as { actionIdentity: string };
    expect(r.rt.store.unusedActionApproval(change.actionIdentity)).not.toBeNull();
    await r.claim();
    expect(r.rt.store.unusedActionApproval(change.actionIdentity)).toBeNull();
  });
});

describe('a replacement', () => {
  it('needs two hours and a worker that asks for it; two such workers get one question', async () => {
    const r = await rig(); await r.approved(); await r.claim();
    r.later(2 * HOUR - 60_000);
    expect(await r.claim(desk, {}, true)).toMatchObject({ answer: 'taken', canRecover: false });
    r.later(2 * 60_000);
    expect(await r.claim(desk)).toMatchObject({ answer: 'taken', canRecover: true });
    expect(r.asked()).toHaveLength(1);
    expect((await r.claim(desk, {}, true)).answer).toBe('ask');
    expect((await r.claim({ machine: 'machine-three', conversation: PLACE }, { stepId: 'again' }, true)).answer).toBe('ask');
    expect(r.asked()).toHaveLength(2);
    expect(r.asked()[1].text).toContain('may have finished');
    expect((await r.claim()).answer).toBe('yours');
  });

  it('the yes releases the step and only then shuts the earlier worker out', async () => {
    const r = await rig(); await r.approved();
    const old = id(await r.claim());
    r.later(3 * HOUR);
    await r.claim(desk, {}, true); await r.yes();
    expect((await r.done(old)).answer).toBe('refused');
    const fresh = await r.claim(desk);
    expect(fresh.answer).toBe('go');
    expect(id(fresh)).not.toBe(old);
    expect((await r.claim()).answer).toBe('taken');
  });

  it('a result that arrives between the question and the yes means no second run', async () => {
    const r = await rig(); await r.approved();
    const old = id(await r.claim());
    r.later(3 * HOUR);
    await r.claim(desk, {}, true);
    expect((await r.done(old)).answer).toBe('done');
    await r.yes();
    expect(await r.claim(desk)).toMatchObject({ answer: 'done', approvalId: old, outputDigest: 'b'.repeat(64) });
  });

  it('an approval that ran out unused is asked again without speaking of an earlier attempt', async () => {
    const r = await rig(); await r.approved();
    r.later(13 * HOUR);
    expect((await r.claim(studio, { notAfter: '2027-01-06T20:00:00Z' })).answer).toBe('ask');
    expect(r.asked()).toHaveLength(2);
    expect(r.asked()[1].text).not.toContain('earlier attempt');
  });

  it('after the deadline a yes releases it again, under a new deadline', async () => {
    const r = await rig(); await r.approved(); await r.claim();
    r.later(13 * HOUR);
    const next = { notAfter: '2027-01-06T20:00:00Z' };
    expect(await r.claim(studio, next)).toMatchObject({ answer: 'taken', canRecover: true });
    expect((await r.claim(studio, next, true)).answer).toBe('ask');
    await r.yes();
    expect((await r.claim(studio, next)).answer).toBe('go');
  });
});

describe('the result', () => {
  it('counts only from the assigned worker, for the approved input and signer, and the first one stays', async () => {
    const r = await rig(); await r.approved();
    const a = id(await r.claim());
    expect((await r.done(a, desk)).answer).toBe('refused');
    expect((await r.done(a, studio, { inputDigest: 'c'.repeat(64) })).answer).toBe('refused');
    expect((await r.done(a, studio, { signer: 'Someone Else' })).answer).toBe('refused');
    await Promise.all([r.done(a), r.done(a, studio, { outputDigest: 'd'.repeat(64) })]);
    r.restart();
    expect(await r.claim(desk)).toMatchObject({ answer: 'done', outputDigest: 'b'.repeat(64) });
  });

  it('a late second signing never replaces the published file', async () => {
    const dir = tmp();
    const one = path.join(dir, 'one'); const two = path.join(dir, 'two');
    fs.writeFileSync(one, 'signed first'); fs.writeFileSync(two, 'signed later');
    const a = await publishSignedOnce(path.join(dir, 'out'), 'approval-1', one);
    const b = await publishSignedOnce(path.join(dir, 'out'), 'approval-1', two);
    expect(b).toEqual(a);
    expect(fs.readFileSync(a.file, 'utf8')).toBe('signed first');
    expect(a.outputDigest).toBe(crypto.createHash('sha256').update('signed first').digest('hex'));
    expect(fs.readdirSync(path.dirname(a.file))).toEqual(['signed']);
    expect((await publishSignedOnce(path.join(dir, 'out'), 'approval-2', two)).outputDigest).toBe(await digestOf(two));
  });
});

it('reads the signer from what macOS says, and tells an unsigned file from an unclear answer', () => {
  expect(signerIn('Executable=/x\nAuthority=Example Signer\nAuthority=Example Root')).toBe('Example Signer');
  expect(signerIn('/x: code object is not signed at all')).toBe('');
  expect(signerIn('')).toBeNull();
});

it('takes no other operation and no unclear field', () => {
  const ok = { operation: 'sign-artifact', target: 't', inputDigest: 'a'.repeat(64), signer: 's', account: 'a', destination: 'd', taskId: 'x', stepId: 'y', notAfter: '2027-01-05T20:00:00Z' };
  expect(parseTaskStep(ok)).toEqual(ok);
  for (const bad of [{ operation: 'pay' }, { inputDigest: 'short' }, { signer: ' ' }, { target: 'a\nb' }, { notAfter: 'soon' }, { account: undefined }]) expect(parseTaskStep({ ...ok, ...bad })).toBeNull();
});

it('any registered machine of this agent may send the command; the lease holder decides', () => {
  const verdict = checkCommandRBAC({ type: 'task-step', request: { op: 'done', approvalId: 'a', inputDigest: 'b', signer: 's' }, conversation: PLACE }, 'm_b', { routerHolder: () => 'm_a' } as never);
  expect(verdict.ok).toBe(true);
});
