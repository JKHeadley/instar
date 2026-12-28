/**
 * One approval for one task step, on whichever machine of this agent the step runs.
 *
 * For a step a session would otherwise ask the owner about. The first operation is `sign-artifact`. Before a
 * second operation is added whose second run sends, spends or overwrites, the record of outcomes must be built.
 *
 * SIX fields decide whether an approval fits; taskId, stepId and notAfter only describe, so another machine finds
 * the approval under its own local names, and the approval's own deadline stays. Only the serving-lease holder decides.
 */
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { actionIdentityOf } from '../../data/effect-kinds.js';
import { SafeFsExecutor } from '../SafeFsExecutor.js';
import type { ProposeResult } from './AccountPathService.js';
import type { TrustChange, TrustJourneyStore } from './TrustJourneyStore.js';

export const TASK_STEP_TOOL = 'sign-artifact';
export const TASK_STEP_KIND = 'signing.modify';
/** Another worker may ask for a replacement this long after the assignment, never by time alone. */
export const TASK_STEP_RECOVER_MS = 2 * 60 * 60_000;
const SIX = ['operation', 'target', 'inputDigest', 'signer', 'account', 'destination'] as const;
const FIELDS = [...SIX, 'taskId', 'stepId', 'notAfter'] as const;

export type TaskStep = Record<typeof FIELDS[number], string>;
/** The machine is the proven sender, the conversation is resolved by that machine's server. Never from the body. */
export interface TaskStepWorker { machine: string; conversation: string }
/** Without `outputDigest` it only asks whether this worker may publish: a wrong file never takes the assignment's one place. */
export interface TaskStepDone { approvalId: string; inputDigest: string; signer: string; outputDigest?: string }
export type TaskStepRequest = { op: 'claim'; step: TaskStep; recover: boolean } | ({ op: 'done' } & TaskStepDone);
export type TaskStepAnswer =
  | { answer: 'go' | 'yours'; approvalId: string; step: TaskStep }
  | { answer: 'taken'; worker: TaskStepWorker; since: string; canRecover: boolean }
  /** `machine` holds the published file. */
  | { answer: 'done'; approvalId: string; outputDigest: string; machine: string }
  | { answer: 'ask'; ask: ProposeResult }
  | { answer: 'wait' | 'refused'; reason: string };

export function parseTaskStep(raw: unknown): TaskStep | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  // eslint-disable-next-line no-control-regex
  if (!FIELDS.every((k) => typeof r[k] === 'string' && (r[k] as string).trim() && (r[k] as string).length <= 200 && !/[\u0000-\u001f\u007f]/.test(r[k] as string))) return null;
  const step = Object.fromEntries(FIELDS.map((k) => [k, r[k]])) as TaskStep;
  return step.operation === TASK_STEP_TOOL && /^[0-9a-f]{64}$/.test(step.inputDigest) && Number.isFinite(Date.parse(step.notAfter)) ? step : null;
}

/** A request as it came from a body or another machine; anything unclear is null. */
export function parseTaskStepRequest(raw: unknown): TaskStepRequest | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (r.op === 'claim') { const step = parseTaskStep(r.step); return step && { op: 'claim', step, recover: r.recover === true }; }
  const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200;
  if (r.op !== 'done' || !text(r.approvalId) || !text(r.inputDigest) || !text(r.signer) || (r.outputDigest !== undefined && !/^[0-9a-f]{64}$/.test(String(r.outputDigest)))) return null;
  return { op: 'done', approvalId: r.approvalId, inputDigest: r.inputDigest, signer: r.signer, ...(r.outputDigest !== undefined ? { outputDigest: String(r.outputDigest) } : {}) };
}

/** The card's one sentence; the exact fields stay on the request record. */
export function taskStepSentence(input: Record<string, unknown>, plain: (v: string, max?: number) => string): string {
  const s = parseTaskStep(input);
  if (!s) return 'Sign a file (details in the record).';
  return `Sign ${plain(s.target, 80)} with ${plain(s.signer, 80)} for ${plain(s.destination, 80)}, valid until ${new Date(s.notAfter).toISOString().slice(0, 16).replace('T', ' ')} UTC?`
    + (input.mayHaveRun === true ? ' An earlier attempt may have finished; this replaces it.' : '');
}

export interface TaskStepDeps {
  store: TrustJourneyStore;
  holdsLease(): boolean;
  /** The current lease, or null when unknown. `behind`: the previous holder's records have not all arrived; `stalled`: they are not coming. */
  lease(): { epoch: number; behind: boolean; stalled: boolean } | null;
  blocked(): boolean;
  propose(change: TrustChange, conversation: string): Promise<ProposeResult>;
  encode(json: string): string;
  now(): Date;
}

/** The holder's decision. One at a time, so two askers can never both pass. */
export function createTaskSteps(d: TaskStepDeps) {
  let tail: Promise<unknown> = Promise.resolve();
  const same = (a: TaskStep, b: TaskStep) => SIX.every((k) => a[k] === b[k]);

  /** Every request for these six fields from this conversation, with what became of it. */
  const known = (step: TaskStep, conversation: string) => d.store.allRequests().flatMap((r) => {
    if (r.change?.kind !== 'one-action' || r.change.toolName !== TASK_STEP_TOOL || r.principal !== 'owner'
      || d.store.requestConversation(r.requestId)?.originConversation !== conversation) return [];
    let input: Record<string, unknown>;
    try { input = JSON.parse(r.change.input) as Record<string, unknown>; } catch { return []; } // @silent-fallback-ok: an unreadable request approves nothing
    const own = parseTaskStep(input);
    if (!own || !same(own, step)) return [];
    const c = d.store.consumptionOf(r.requestId);
    const approval = c ? d.store.actionApproval(r.change.actionIdentity, c.consumptionId) : null;
    return [{ request: r, change: r.change, step: own, replaces: typeof input.replaces === 'string' ? input.replaces.split(',') : [], epoch: Number(input.epoch), blind: input.blind === true, approval, use: approval ? d.store.taskStepUse(approval.approvalId) : null }];
  });

  type Known = ReturnType<typeof known>;
  /** Only an accepted replacement shuts an earlier assignment out. One asked blind (records missing) replaces every earlier epoch's. */
  const replacedIn = (all: Known, x: Known[number]) => all.some((y) => y.approval && (y.replaces.includes(x.approval!.approvalId) || (y.blind && x.epoch < y.epoch)));

  const claim = async (step: TaskStep, recover: boolean, worker: TaskStepWorker, lease: { epoch: number; behind: boolean }): Promise<TaskStepAnswer> => {
    const nowMs = d.now().getTime();
    const all = known(step, worker.conversation);
    const approved = all.filter((x) => x.approval && !replacedIn(all, x));
    for (const x of all) {
      const done = x.approval && d.store.taskStepDone(x.approval.approvalId);
      if (done) return { answer: 'done', ...done };
    }
    const live = (x: typeof approved[number]) => Date.parse(x.step.notAfter) > nowMs && (!x.approval!.expiresAt || Date.parse(x.approval!.expiresAt) > nowMs);
    // With records missing, an unused approval of an earlier epoch may have been given out by the machine that is gone.
    const unsure = (x: Known[number]) => lease.behind && x.epoch !== lease.epoch;
    const valid = approved.filter((x) => live(x) && (x.use || !unsure(x)));
    if (valid.length === 1) {
      const { approval, use, step: own } = valid[0];
      if (!use) {
        const w = await d.store.write('dispatch', { approvalId: approval!.approvalId, actionIdentity: valid[0].change.actionIdentity, machine: worker.machine, caller: worker.conversation, leaseEpoch: lease.epoch }, `tj:dispatch:${approval!.approvalId}`);
        return w.ok ? { answer: 'go', approvalId: approval!.approvalId, step: own } : { answer: 'wait', reason: 'the assignment could not be recorded' };
      }
      if (use.machine === worker.machine && use.conversation === worker.conversation) return { answer: 'yours', approvalId: approval!.approvalId, step: own };
    }
    const used = approved.filter((x) => x.use).sort((a, b) => a.use!.at.localeCompare(b.use!.at)).pop();
    if (used && valid.length <= 1) {
      const canRecover = !live(used) || nowMs - Date.parse(used.use!.at) >= TASK_STEP_RECOVER_MS;
      if (!canRecover || !recover) return { answer: 'taken', worker: { machine: used.use!.machine, conversation: used.use!.conversation }, since: used.use!.at, canRecover };
    }
    // One open question for the same six fields, whatever the local names in it.
    const open = all.find((x) => x.request.status === 'open' && !unsure(x) && Date.parse(x.request.expiresAt) > nowMs && Date.parse(x.step.notAfter) > nowMs);
    if (open) return { answer: 'ask', ask: await d.propose(open.change, worker.conversation) };
    if (Date.parse(step.notAfter) <= nowMs) return { answer: 'refused', reason: 'notAfter is in the past' };
    const input = { ...step, epoch: lease.epoch, ...(lease.behind ? { blind: true } : {}), ...(lease.behind || approved.some((x) => x.use) ? { mayHaveRun: true } : {}),
      ...(approved.length ? { replaces: approved.map((x) => x.approval!.approvalId).join(',') } : {}) };
    return { answer: 'ask', ask: await d.propose({ kind: 'one-action', actionIdentity: actionIdentityOf(TASK_STEP_TOOL, input), toolName: TASK_STEP_TOOL, effectKind: TASK_STEP_KIND, input: d.encode(JSON.stringify(input)) }, worker.conversation) };
  };

  /** A finished step is recorded once, by its assigned worker, against the approved input and signer. Grants nothing. */
  const done = async (r: TaskStepDone, worker: TaskStepWorker, behind: boolean): Promise<TaskStepAnswer> => {
    const use = d.store.taskStepUse(r.approvalId);
    const request = d.store.allRequests().find((x) => d.store.consumptionOf(x.requestId)?.consumptionId === r.approvalId);
    if (behind && (!use || !request)) return { answer: 'wait', reason: 'the records of this assignment have not arrived here yet' };
    const step = request?.change?.kind === 'one-action' ? parseTaskStep(JSON.parse(request.change.input)) : null;
    if (!use || !step || use.machine !== worker.machine || use.conversation !== worker.conversation) return { answer: 'refused', reason: 'this step is not assigned to this worker' };
    const all = known(step, worker.conversation);
    if (all.some((x) => x.approval?.approvalId === r.approvalId && replacedIn(all, x))) return { answer: 'refused', reason: 'this assignment was replaced' };
    if (r.inputDigest !== step.inputDigest || r.signer !== step.signer) return { answer: 'refused', reason: 'the file or the signer is not the approved one' };
    if (!r.outputDigest) return { answer: 'yours', approvalId: r.approvalId, step };
    if (!d.store.taskStepDone(r.approvalId)) await d.store.write('task-step-done', { approvalId: r.approvalId, bodySha: r.outputDigest, machine: worker.machine }, `tj:task-step-done:${r.approvalId}`);
    const kept = d.store.taskStepDone(r.approvalId);
    return kept ? { answer: 'done', ...kept } : { answer: 'wait', reason: 'the result could not be recorded' };
  };

  return (r: TaskStepRequest, worker: TaskStepWorker): Promise<TaskStepAnswer> => {
    const run = tail.then(async (): Promise<TaskStepAnswer> => {
      if (!d.holdsLease()) return { answer: 'wait', reason: 'this machine does not decide approvals now' };
      const lease = d.lease();
      // Before anything is looked up: what the earlier holder knew may still be missing here.
      if (!lease || (lease.behind && !lease.stalled)) return { answer: 'wait', reason: 'the machine that decides has just changed' };
      if (r.op === 'done') return done(r, worker, lease.behind);
      if (d.blocked()) return { answer: 'refused', reason: 'the person set this kind of action to never' };
      return claim(r.step, r.recover, worker, lease);
    });
    tail = run.catch(() => undefined);
    return run;
  };
}

export async function digestOf(file: string): Promise<string> {
  const h = crypto.createHash('sha256');
  for await (const part of fs.createReadStream(file)) h.update(part as Buffer);
  return h.digest('hex');
}

/** Publishes a signed file once per assignment: created only if absent, so a later attempt never replaces it. */
export async function publishSignedOnce(dir: string, approvalId: string, signedFile: string): Promise<{ file: string; outputDigest: string }> {
  const own = path.join(dir, crypto.createHash('sha256').update(approvalId).digest('hex').slice(0, 32));
  fs.mkdirSync(own, { recursive: true, mode: 0o700 });
  const file = path.join(own, 'signed');
  const temp = path.join(own, `.${crypto.randomBytes(8).toString('hex')}`);
  await fs.promises.copyFile(signedFile, temp, fs.constants.COPYFILE_EXCL);
  try { fs.linkSync(temp, file); } catch (err) { if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err; }
  finally { SafeFsExecutor.safeUnlinkSync(temp, { operation: 'src/core/trustJourney/taskStep.ts:publishSignedOnce' }); }
  return { file, outputDigest: await digestOf(file) };
}

/** The signer in macOS's answer: '' = not signed at all; null = it cannot tell, then the worker's word is compared. */
export const signerIn = (said: string): string | null => /^Authority=(.+)$/m.exec(said)?.[1] ?? (/code object is not signed at all/.test(said) ? '' : null);
export const signerOf = (file: string): Promise<string | null> => (process.platform !== 'darwin' ? Promise.resolve(null)
  : new Promise((resolve) => execFile('/usr/bin/codesign', ['-dvv', file], { timeout: 10_000 }, (_err, out, err) => resolve(signerIn(`${err}\n${out}`)))));
