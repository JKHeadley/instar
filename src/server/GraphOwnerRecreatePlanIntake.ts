/**
 * graph-owner-groups-recreate §2.5 step 3: the one-shot plan intake on the lease holder.
 *
 * The M5 builds the plan (it alone can open the old title bundles), seals it to the holder's encryption key with
 * encryptForSync, and sends it over a machine-authenticated route. The route does not depend on graph membership
 * or a graph bearer token (those are what set-aside removes). Confidentiality comes from the seal; integrity from
 * the planHash the owner later signs. This handler accepts:
 *   - only from the source machine the preparation named (never any registered machine, never a revoked one);
 *   - only while intake is open, exactly one plan, and nothing after the proposal;
 *   - only up to a size cap derived from the largest displayable plan;
 * and logs the sender and the hash.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { decryptFromSync, type EncryptedSecretPayload } from '../core/SecretStore.js';
import { canonicalHash } from '../core/GraphWitnessTypes.js';
import { checkPreview, type RecreateEntry } from '../core/GraphOwnerRecreatePlan.js';

export const PLAN_INTAKE_FILE = path.join('state', 'graph-owner-recreate', 'plan-intake.json');
export const PLAN_RECEIVED_FILE = path.join('state', 'graph-owner-recreate', 'plan-received.json');
/**
 * 256 KiB. The largest plan the phone can show whole is 40 lines of 400 characters, at most 4 bytes each, so
 * 64 KiB of text; entry fields and the sealing overhead (base64 plus the envelope) stay well under 4x that.
 */
export const PLAN_INTAKE_MAX_BYTES = 256 * 1024;

interface IntakeState { v: 1; runId: string; expectedSource: string; open: boolean }

export type PlanIntakeResult = { status: 200; body: { accepted: true; planHash: string } } | { status: 400 | 403 | 409 | 413 | 503; body: { error: string } };

export interface PlanIntakeDeps {
  stateDir: string;
  ownEncryptionPrivateKey: crypto.KeyLike;
  isRevoked(machineId: string): boolean;
  log(event: string, detail: Record<string, unknown>): void;
}

function read<T>(file: string): T | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; }
}

/** Opened by the preparation step on the holder, naming the run and the one machine allowed to send. */
export function openPlanIntake(stateDir: string, runId: string, expectedSource: string): void {
  const file = path.join(stateDir, PLAN_INTAKE_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify({ v: 1, runId, expectedSource, open: true } satisfies IntakeState), { mode: 0o600 });
}
/** Closed at proposal: no replacement plan is accepted afterwards. */
export function closePlanIntake(stateDir: string): void {
  const file = path.join(stateDir, PLAN_INTAKE_FILE);
  const s = read<IntakeState>(file);
  if (s) fs.writeFileSync(file, JSON.stringify({ ...s, open: false }), { mode: 0o600 });
}

export function receivePlan(rawBody: unknown, bodyBytes: number, senderMachineId: string, deps: PlanIntakeDeps): PlanIntakeResult {
  if (bodyBytes > PLAN_INTAKE_MAX_BYTES) return { status: 413, body: { error: 'plan-too-large' } };
  const intake = read<IntakeState>(path.join(deps.stateDir, PLAN_INTAKE_FILE));
  if (!intake) return { status: 503, body: { error: 'plan-intake-not-open' } };
  if (!intake.open) return { status: 409, body: { error: 'plan-intake-closed' } };
  if (senderMachineId !== intake.expectedSource || deps.isRevoked(senderMachineId)) {
    deps.log('graph-owner-recreate-plan-refused', { sender: senderMachineId, reason: 'unexpected-sender' });
    return { status: 403, body: { error: 'plan-sender-not-allowed' } };
  }
  const receivedFile = path.join(deps.stateDir, PLAN_RECEIVED_FILE);
  if (fs.existsSync(receivedFile)) return { status: 409, body: { error: 'plan-already-received' } };
  const body = rawBody as { runId?: unknown; sealed?: unknown } | null;
  if (!body || body.runId !== intake.runId || !body.sealed || typeof body.sealed !== 'object') return { status: 400, body: { error: 'plan-body-invalid' } };
  let entries: RecreateEntry[], sourceHash: string;
  try {
    const priv = deps.ownEncryptionPrivateKey instanceof crypto.KeyObject ? deps.ownEncryptionPrivateKey : crypto.createPrivateKey(deps.ownEncryptionPrivateKey);
    const opened = decryptFromSync(body.sealed as EncryptedSecretPayload, priv) as { entries?: unknown; sourceHash?: unknown };
    if (!Array.isArray(opened.entries) || typeof opened.sourceHash !== 'string' || !/^[0-9a-f]{64}$/.test(opened.sourceHash)) throw new Error('entries');
    sourceHash = opened.sourceHash;
    entries = opened.entries as RecreateEntry[];
    checkPreview(entries);
  } catch { return { status: 400, body: { error: 'plan-unsealable-or-invalid' } }; } // @silent-fallback-ok: refused to the sender with a code; nothing is stored
  const planHash = canonicalHash(entries);
  fs.writeFileSync(receivedFile, JSON.stringify({ v: 1, runId: intake.runId, sender: senderMachineId, planHash, sourceHash, entries }), { mode: 0o600, flag: 'wx' });
  deps.log('graph-owner-recreate-plan-received', { sender: senderMachineId, planHash });
  return { status: 200, body: { accepted: true, planHash } };
}
