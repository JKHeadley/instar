import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, it, expect, beforeEach } from 'vitest';
import { encryptForSync } from '../../src/core/SecretStore.js';
import { canonicalHash } from '../../src/core/GraphWitnessTypes.js';
import { openPlanIntake, closePlanIntake, receivePlan, PLAN_INTAKE_MAX_BYTES, PLAN_RECEIVED_FILE, type PlanIntakeDeps } from '../../src/server/GraphOwnerRecreatePlanIntake.js';

const M5 = 'm_a804869356b259820b3236e7c5a2ae7d', OLD = 'm_03b30f5b32c6ef3eb0afd3ca7054e252', OTHER = 'm_4cbc0d4a0c557cf7e221882f9b42518f';
const entries = [{ oldGroupId: 'g1', title: 'Group 1', conversation: { platform: 'telegram', chatId: '-1003742343280', topicId: 101, name: 'Topic 101' } }];

function keys() {
  const pair = crypto.generateKeyPairSync('x25519');
  const raw = pair.publicKey.export({ type: 'spki', format: 'der' });
  return { pub: raw.subarray(raw.length - 32).toString('base64'), priv: pair.privateKey };
}

describe('graph-owner-groups-recreate plan intake (one shot, M5 only)', () => {
  let stateDir: string; let k: ReturnType<typeof keys>; let logs: Array<[string, Record<string, unknown>]>;
  beforeEach(() => { stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-intake-')); k = keys(); logs = []; });
  const deps = (): PlanIntakeDeps => ({ stateDir, ownEncryptionPrivateKey: k.priv, isRevoked: (id) => id === OLD, log: (e, d) => logs.push([e, d]) });
  const body = (runId = 'run-1', pub = k.pub) => ({ runId, sealed: encryptForSync({ entries, sourceHash: 'b'.repeat(64) } as Record<string, unknown>, pub) });

  it('accepts the sealed plan once, from the named source, and stores it 0600 with its hash', () => {
    openPlanIntake(stateDir, 'run-1', M5);
    const r = receivePlan(body(), 1000, M5, deps());
    expect(r).toEqual({ status: 200, body: { accepted: true, planHash: canonicalHash(entries) } });
    const file = path.join(stateDir, PLAN_RECEIVED_FILE);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(logs.at(-1)).toEqual(['graph-owner-recreate-plan-received', { sender: M5, planHash: canonicalHash(entries) }]);
    expect(receivePlan(body(), 1000, M5, deps())).toEqual({ status: 409, body: { error: 'plan-already-received' } });
  });
  it.each([
    ['another registered machine', OTHER, 403, 'plan-sender-not-allowed'],
    ['the revoked old Studio', OLD, 403, 'plan-sender-not-allowed'],
  ])('refuses %s', (_l, sender, status, error) => {
    openPlanIntake(stateDir, 'run-1', sender === OLD ? OLD : M5);
    expect(receivePlan(body(), 1000, sender, deps())).toEqual({ status, body: { error } });
  });
  it('refuses when intake is not open, after it closes, when too large, or for another run', () => {
    expect(receivePlan(body(), 1000, M5, deps())).toMatchObject({ status: 503 });
    openPlanIntake(stateDir, 'run-1', M5);
    expect(receivePlan(body(), PLAN_INTAKE_MAX_BYTES + 1, M5, deps())).toMatchObject({ status: 413 });
    expect(receivePlan(body('run-2'), 1000, M5, deps())).toMatchObject({ status: 400 });
    closePlanIntake(stateDir);
    expect(receivePlan(body(), 1000, M5, deps())).toMatchObject({ status: 409, body: { error: 'plan-intake-closed' } });
  });
  it('refuses a plan sealed to another machine', () => {
    openPlanIntake(stateDir, 'run-1', M5);
    expect(receivePlan(body('run-1', keys().pub), 1000, M5, deps())).toEqual({ status: 400, body: { error: 'plan-unsealable-or-invalid' } });
  });
});
