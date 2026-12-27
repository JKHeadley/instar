/**
 * signed-helper-placement (docs/specs/signed-helper-placement.md): the request record, the
 * receiver and the sender in isolation, plus the transport seam on both placement selectors.
 *
 * The fixtures Identity asked for that live at this layer: both switches off by default,
 * receiver authorization of the verified origin and the placement scope, a ledger written by
 * another machine, exact duplicate, reuse with other fields, capacity refusal (no local launch
 * on the origin), lost reply reconciled under the same request id, and a crash during admission
 * on both sides of the "session started but outcome not recorded" boundary. Wrong recipient,
 * unauthorized sender and envelope replay run through a real dispatcher in the integration test.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  HelperPlacementLedger, HelperPlacementReceiver, NO_MESH_ADDRESS, PLACEMENT_LEDGER_MAX, PLACEMENT_ROW_MIN_KEEP_MS,
  PLACEMENT_UNSETTLED_KEEP_MS,
  forwardSignedPlacement, mintPlacementRequestId, normalizePlacementCommand, placementAnswerToOutcome,
  placementPayloadHash, placementReceiptCanonical, signedPlacementReceiveAdvertised, signedPlacementReceivePolicy, signedPlacementSendEnabled,
  verifyPlacementReceipt,
  type HelperPlacementCommand, type HelperPlacementPayload, type PlacementReceipt, type PlacementRequestRow, type SignedPlacementReceivePolicy,
} from '../../src/core/signedHelperPlacement.js';
import { generateSigningKeyPair, sign as edSign, verify as edVerify } from '../../src/core/MachineIdentity.js';
import { NO_SIGNED_PLACEMENT_REASON, previewPlacement, type ForwardOutcome } from '../../src/core/heavyWorkPlacement.js';
import { AgentSessionPlacementService, AgentSessionPlacementStore, PENDING_RECHECK_MS, RECONCILE_WINDOW_MS, agentSessionReservations, decideAgentSessionPlacement } from '../../src/core/agentSessionPlacement.js';
import { getInitDefaults, getMigrationDefaults } from '../../src/config/ConfigDefaults.js';
import { DARK_GATE_EXCLUSIONS } from '../../src/core/devGatedFeatures.js';
import { peerAuthRefusals } from '../../src/core/peerAuthRefusals.js';
import { checkCommandRBAC } from '../../src/core/MeshRpc.js';
import { MESH_VERB_FENCE_CLASS, fenceAllowsTo } from '../../src/core/meshVerbFenceClass.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { MeshRpcClientResult } from '../../src/core/MeshRpcClient.js';
import type { MachineCapacity } from '../../src/core/types.js';

const STUDIO = 'm_studio';
const MINI = 'm_mini';
const RID = 'request-id-0000000000000001';
const RID2 = 'request-id-0000000000000002';

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shp-unit-'));
  peerAuthRefusals.resetForTesting();
  peerAuthRefusals.setSinkForTesting({ raise: () => {}, clear: () => {} });
});
afterEach(() => {
  peerAuthRefusals.resetForTesting();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/signed-helper-placement.test.ts' });
});

const cmd = (over: Partial<HelperPlacementCommand> = {}): HelperPlacementCommand => ({
  type: 'helper-placement', requestId: RID, name: 'helper-one', prompt: 'do the work', workWeight: 'standard', ...over,
});

const started = (id = 'sess-1'): ForwardOutcome => ({ kind: 'started', status: 201, body: { id, tmuxSession: 'echo-helper-one', name: 'helper-one' } });
const refused = (code: string, status = 409): ForwardOutcome => ({ kind: 'refused', status, body: { error: `${code} (test)`, code }, code });
const unknown = (): ForwardOutcome => ({ kind: 'unconfirmed', status: null, detail: 'TimeoutError' });

interface Rig {
  receiver: HelperPlacementReceiver;
  ledger: HelperPlacementLedger;
  admitted: HelperPlacementPayload[];
  sessions: Array<{ id: string; tmuxSession: string; name: string; startedAtMs: number }>;
}

/** A receiver over a real on-disk ledger. `bootId` differs per rig, as it does per server process. */
/** Receiving on, for the origins and weights these fixtures use, unless a test narrows it. */
const policyOf = (o: { enabled?: boolean; origins?: string[]; weights?: Array<'light' | 'standard' | 'heavy'> } = {}): SignedPlacementReceivePolicy => ({
  enabled: o.enabled ?? true,
  allowedOrigins: new Set<string>(o.origins ?? [STUDIO, 'm_laptop']),
  allowedWorkWeights: new Set<'light' | 'standard' | 'heavy'>(o.weights ?? ['light', 'standard', 'heavy']),
});

/** Real Ed25519 keys: the Mini signs receipts, the Studio verifies against the Mini's registered key. */
const KEYS = { [MINI]: generateSigningKeyPair(), [STUDIO]: generateSigningKeyPair(), other: generateSigningKeyPair() };
const registryVerify = (c: string, sig: string, id: string) => !!KEYS[id] && edVerify(c, sig, KEYS[id].publicKey);
const studioReceipts = { origin: STUDIO, verify: registryVerify };

function rig(o: { admit?: (p: HelperPlacementPayload, n: number) => Promise<ForwardOutcome> | ForwardOutcome; enabled?: boolean; policy?: () => SignedPlacementReceivePolicy; bootId?: string; sessions?: Rig['sessions']; perMinute?: number; ledger?: HelperPlacementLedger; signs?: boolean } = {}): Rig {
  const ledger = o.ledger ?? new HelperPlacementLedger(path.join(dir, 'helper-placement-requests.json'), MINI);
  const admitted: HelperPlacementPayload[] = [];
  const sessions = o.sessions ?? [];
  const receiver = new HelperPlacementReceiver({
    policy: o.policy ?? (() => policyOf({ enabled: o.enabled ?? true })),
    selfMachineId: MINI,
    bootId: o.bootId ?? `boot-${Math.random()}`,
    ledger,
    admit: async (p) => { admitted.push(p); return (o.admit ?? (() => started()))(p, admitted.length); },
    findSession: (name, sinceMs, untilMs) => {
      const s = sessions.find((x) => x.name === name && x.startedAtMs >= sinceMs && x.startedAtMs <= untilMs);
      return s ? { id: s.id, tmuxSession: s.tmuxSession } : null;
    },
    ...(o.perMinute !== undefined ? { maxAdmissionsPerOriginPerMinute: o.perMinute } : {}),
    ...(o.signs ? { signReceipt: (c: string) => edSign(c, KEYS[MINI].privateKey) } : {}),
  });
  return { receiver, ledger, admitted, sessions };
}

describe('the two switches and the command shape', () => {
  it('both controls are off by default: the shipped defaults set both false with empty lists, and both are dark-gate exclusions', () => {
    // Read through the exported accessors that init and every update use (the literal is not
    // exported: importing it gave undefined and hid what agents really ship, Mini run 734).
    type D = { multiMachine?: { placement?: { signedPlacement?: unknown } } };
    const shipped = [getInitDefaults('standalone'), getInitDefaults('managed-project'), getMigrationDefaults('standalone'), getMigrationDefaults('managed-project')]
      .map((d) => (d as D).multiMachine?.placement?.signedPlacement);
    for (const each of shipped) expect(each).toEqual({ send: { enabled: false }, receive: { enabled: false, allowedOrigins: [], allowedWorkWeights: [] } });
    const sp = shipped[0];
    const cfg = { multiMachine: { placement: { signedPlacement: sp } } } as never;
    expect(signedPlacementSendEnabled(cfg)).toBe(false);
    expect(signedPlacementReceivePolicy(cfg).enabled).toBe(false);
    expect(signedPlacementReceiveAdvertised(cfg)).toBe(false);
    const paths = DARK_GATE_EXCLUSIONS.map((e) => e.configPath);
    expect(paths).toContain('multiMachine.placement.signedPlacement.send.enabled');
    expect(paths).toContain('multiMachine.placement.signedPlacement.receive.enabled');
    expect(paths).not.toContain('multiMachine.placement.signedPlacement.enabled');
  });

  it('each switch is on only for an explicit true, and turning one on never turns on the other', () => {
    expect(signedPlacementSendEnabled(undefined)).toBe(false);
    expect(signedPlacementSendEnabled({})).toBe(false);
    expect(signedPlacementSendEnabled({ multiMachine: { placement: { signedPlacement: { send: { enabled: 'true' } } } } })).toBe(false);
    // The retired single switch turns nothing on.
    expect(signedPlacementSendEnabled({ multiMachine: { placement: { signedPlacement: { enabled: true } as never } } })).toBe(false);
    expect(signedPlacementReceivePolicy({ multiMachine: { placement: { signedPlacement: { enabled: true } as never } } }).enabled).toBe(false);
    const sendOnly = { multiMachine: { placement: { signedPlacement: { send: { enabled: true } } } } };
    expect(signedPlacementSendEnabled(sendOnly)).toBe(true);
    expect(signedPlacementReceivePolicy(sendOnly).enabled).toBe(false);
    const receiveOnly = { multiMachine: { placement: { signedPlacement: { receive: { enabled: true, allowedOrigins: [STUDIO], allowedWorkWeights: ['light'] } } } } };
    expect(signedPlacementSendEnabled(receiveOnly)).toBe(false);
    expect(signedPlacementReceivePolicy(receiveOnly).enabled).toBe(true);
  });

  it('the receive policy keeps only well-formed origins and known weights; it advertises only with both lists non-empty', () => {
    const p = signedPlacementReceivePolicy({ multiMachine: { placement: { signedPlacement: { receive: { enabled: true, allowedOrigins: [STUDIO, 5, 'has space', ''], allowedWorkWeights: ['light', 'huge', null] } } } } });
    expect([...p.allowedOrigins]).toEqual([STUDIO]);
    expect([...p.allowedWorkWeights]).toEqual(['light']);
    const on = (origins: unknown, weights: unknown) => signedPlacementReceiveAdvertised({ multiMachine: { placement: { signedPlacement: { receive: { enabled: true, allowedOrigins: origins, allowedWorkWeights: weights } } } } });
    expect(on([STUDIO], ['light'])).toBe(true);
    expect(on([], ['light'])).toBe(false);
    expect(on([STUDIO], [])).toBe(false);
    expect(on('m_studio', ['light'])).toBe(false);
  });

  it('accepts only the fields the bearer forward carried, and refuses any other field by name', () => {
    const ok = normalizePlacementCommand(cmd({ framework: 'claude-code', model: 'claude-fable-5-2' }));
    expect(ok).toEqual({ requestId: RID, payload: { name: 'helper-one', prompt: 'do the work', workWeight: 'standard', framework: 'claude-code', model: 'claude-fable-5-2' } });
    expect(normalizePlacementCommand({ ...cmd(), topicId: 5 })).toBe('unsupported-field:topicId');
    expect(normalizePlacementCommand({ ...cmd(), origin: STUDIO })).toBe('unsupported-field:origin');
    expect(normalizePlacementCommand({ ...cmd(), jobSlug: 'x' })).toBe('unsupported-field:jobSlug');
  });

  it('refuses a malformed id, name, prompt or weight', () => {
    expect(normalizePlacementCommand(cmd({ requestId: 'short' }))).toBe('bad-request-id');
    expect(normalizePlacementCommand(cmd({ name: 'has space' }))).toBe('bad-name');
    expect(normalizePlacementCommand(cmd({ prompt: '' }))).toBe('bad-prompt');
    expect(normalizePlacementCommand(cmd({ workWeight: 'huge' as never }))).toBe('bad-work-weight');
    expect(normalizePlacementCommand(null)).toBe('not-an-object');
  });

  it('the payload hash binds origin, recipient and every accepted field', () => {
    const p: HelperPlacementPayload = { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' };
    const h = placementPayloadHash(STUDIO, MINI, p);
    expect(placementPayloadHash(STUDIO, MINI, { ...p })).toBe(h);
    expect(placementPayloadHash('m_other', MINI, p)).not.toBe(h);
    expect(placementPayloadHash(STUDIO, 'm_other', p)).not.toBe(h);
    expect(placementPayloadHash(STUDIO, MINI, { ...p, prompt: 'do other work' })).not.toBe(h);
    expect(placementPayloadHash(STUDIO, MINI, { ...p, workWeight: 'heavy' })).not.toBe(h);
    expect(placementPayloadHash(STUDIO, MINI, { ...p, model: 'm' })).not.toBe(h);
  });

  it('a minted request id passes its own shape check and is not repeated', () => {
    const a = mintPlacementRequestId();
    expect(normalizePlacementCommand(cmd({ requestId: a }))).not.toBeTypeOf('string');
    expect(mintPlacementRequestId()).not.toBe(a);
  });
});

describe('mesh classification', () => {
  it('any registered peer may ask (the handler is the gate), and the verb is work: never sent to a below-build machine', () => {
    const rbac = { routerHolder: () => 'm_someone_else', ownerOf: () => null, placementTargetOf: () => null };
    expect(checkCommandRBAC(cmd(), STUDIO, rbac)).toEqual({ ok: true, reason: 'ok' });
    expect(MESH_VERB_FENCE_CLASS['helper-placement'].cls).toBe('work');
    expect(fenceAllowsTo('helper-placement')).toBe(false);
  });
});

describe('the receiver', () => {
  it('refuses everything while the receiving switch is off, and writes nothing', async () => {
    const r = rig({ enabled: false });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'signed-placement-off' });
    expect(r.admitted).toHaveLength(0);
    expect(r.ledger.size()).toBe(0);
  });

  it('unauthorized sender: a verified origin the receiver did not list is refused before anything is read, recorded or admitted', async () => {
    const r = rig({ policy: () => policyOf({ origins: ['m_laptop'] }) });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'origin-not-authorized', requestId: null });
    // Even a malformed command from an unlisted origin gets only that answer.
    expect(await r.receiver.handle({ junk: true }, STUDIO)).toMatchObject({ code: 'origin-not-authorized' });
    expect(r.admitted).toHaveLength(0);
    expect(r.ledger.size()).toBe(0);
  });

  it('an empty origin list authorizes nobody, even with receiving on', async () => {
    const r = rig({ policy: () => policyOf({ origins: [] }) });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ code: 'origin-not-authorized' });
    expect(r.admitted).toHaveLength(0);
  });

  it('placement scope: a work weight the receiver did not list is refused with no row and no admission', async () => {
    const r = rig({ policy: () => policyOf({ weights: ['light'] }) });
    expect(await r.receiver.handle(cmd({ workWeight: 'heavy' }), STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'scope-not-authorized' });
    expect(r.admitted).toHaveLength(0);
    expect(r.ledger.size()).toBe(0);
    expect(await r.receiver.handle(cmd({ workWeight: 'light' }), STUDIO)).toMatchObject({ ok: true, status: 'started' });
    expect(r.admitted).toHaveLength(1);
  });

  it('the policy is read per request: revoking an origin refuses its next command, even an exact duplicate', async () => {
    let origins = [STUDIO];
    const r = rig({ policy: () => policyOf({ origins }) });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ status: 'started', duplicate: false });
    origins = [];
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ status: 'refused', code: 'origin-not-authorized' });
    expect(r.admitted).toHaveLength(1);
  });

  it('a policy read that throws authorizes nothing', async () => {
    const r = rig({ policy: () => { throw new Error('config gone'); } });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ code: 'signed-placement-off' });
    expect(r.admitted).toHaveLength(0);
  });

  it('refuses a malformed command before any admission', async () => {
    const r = rig();
    expect(await r.receiver.handle({ ...cmd(), targetMachineId: 'm_x' }, STUDIO)).toMatchObject({ ok: false, code: 'malformed', error: 'unsupported-field:targetMachineId' });
    expect(r.admitted).toHaveLength(0);
  });

  it('starts once, records the outcome durably, and answers an exact duplicate from the record', async () => {
    const r = rig();
    const first = await r.receiver.handle(cmd(), STUDIO);
    expect(first).toEqual({ ok: true, status: 'started', requestId: RID, name: 'helper-one', sessionId: 'sess-1', tmuxSession: 'echo-helper-one', duplicate: false });
    const again = await r.receiver.handle(cmd(), STUDIO);
    expect(again).toMatchObject({ ok: true, status: 'started', sessionId: 'sess-1', duplicate: true });
    expect(r.admitted).toHaveLength(1);
    // Durable: a new process (new ledger object, new boot id) answers the same record without admitting.
    const later = rig();
    expect(await later.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: true, status: 'started', sessionId: 'sess-1', duplicate: true });
    expect(later.admitted).toHaveLength(0);
  });

  it('writes the admitting row BEFORE admission begins', async () => {
    let seenDuringAdmit: string | undefined;
    const r = rig({ admit: () => { seenDuringAdmit = r.ledger.get(STUDIO, RID)?.state; return started(); } });
    await r.receiver.handle(cmd(), STUDIO);
    expect(seenDuringAdmit).toBe('admitting');
    expect(r.ledger.get(STUDIO, RID)?.state).toBe('started');
  });

  it('refuses the same request id with different fields, and starts nothing', async () => {
    const r = rig();
    await r.receiver.handle(cmd(), STUDIO);
    for (const changed of [cmd({ prompt: 'other work' }), cmd({ name: 'helper-two' }), cmd({ workWeight: 'heavy' }), cmd({ model: 'claude-opus-5-5' })]) {
      expect(await r.receiver.handle(changed, STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'request-id-reused' });
    }
    expect(r.admitted).toHaveLength(1);
  });

  it('takes the origin from the verified sender: the same id from another machine is its own request', async () => {
    const r = rig({ admit: (_p, n) => started(`sess-${n}`) });
    const a = await r.receiver.handle(cmd(), STUDIO);
    const b = await r.receiver.handle(cmd({ name: 'helper-other' }), 'm_laptop');
    expect(a).toMatchObject({ sessionId: 'sess-1', duplicate: false });
    expect(b).toMatchObject({ sessionId: 'sess-2', duplicate: false });
    expect(r.ledger.get('m_laptop', RID)?.origin).toBe('m_laptop');
  });

  it('records a capacity refusal and answers a duplicate with it, without asking admission again', async () => {
    const r = rig({ admit: () => refused('session-capacity-refused') });
    const first = await r.receiver.handle(cmd(), STUDIO);
    expect(first).toMatchObject({ ok: false, status: 'refused', code: 'session-capacity-refused', targetStatus: 409, duplicate: false });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'session-capacity-refused', duplicate: true });
    expect(r.admitted).toHaveLength(1);
    // A later request (a new id) is judged fresh by the ordinary admission.
    expect(await r.receiver.handle(cmd({ requestId: RID2 }), STUDIO)).toMatchObject({ code: 'session-capacity-refused', duplicate: false });
    expect(r.admitted).toHaveLength(2);
  });

  it('lost reply: a retry that arrives while the first is still being admitted shares its one outcome', async () => {
    let release!: (o: ForwardOutcome) => void;
    const r = rig({ admit: () => new Promise<ForwardOutcome>((res) => { release = res; }) });
    const first = r.receiver.handle(cmd(), STUDIO);
    await Promise.resolve();
    const retry = r.receiver.handle(cmd(), STUDIO);
    const changed = await r.receiver.handle(cmd({ prompt: 'other' }), STUDIO);
    expect(changed).toMatchObject({ ok: false, code: 'request-id-reused' });
    release(started());
    expect(await first).toMatchObject({ ok: true, status: 'started', sessionId: 'sess-1', duplicate: false });
    expect(await retry).toMatchObject({ ok: true, status: 'started', sessionId: 'sess-1', duplicate: true });
    expect(r.admitted).toHaveLength(1);
  });

  it('an unknown admission outcome is never admitted again by the same process', async () => {
    const r = rig({ admit: () => unknown(), bootId: 'boot-A' });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'unconfirmed' });
    expect(r.ledger.get(STUDIO, RID)?.state).toBe('admitting');
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'unconfirmed', detail: 'admission-outcome-unknown' });
    expect(r.admitted).toHaveLength(1);
    // Once the slow start shows up in this machine's session records, the retry reports it.
    r.sessions.push({ id: 'sess-late', tmuxSession: 'echo-helper-one', name: 'helper-one', startedAtMs: Date.now() });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: true, status: 'started', sessionId: 'sess-late', duplicate: true, reconciled: true });
    expect(r.admitted).toHaveLength(1);
    expect(r.ledger.get(STUDIO, RID)).toMatchObject({ state: 'started', reconciled: true });
  });

  it('crash AFTER the session started but BEFORE the outcome was recorded: the retry finds the session and starts nothing', async () => {
    // Process A: the row is written, the session starts, the process dies before settling.
    const a = new HelperPlacementLedger(path.join(dir, 'helper-placement-requests.json'), MINI);
    a.begin(STUDIO, RID, placementPayloadHash(STUDIO, MINI, { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' }), 'helper-one', 'boot-A');
    // Process B boots with the session on record.
    const b = rig({ bootId: 'boot-B', sessions: [{ id: 'sess-crash', tmuxSession: 'echo-helper-one', name: 'helper-one', startedAtMs: Date.now() }] });
    expect(await b.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: true, status: 'started', sessionId: 'sess-crash', duplicate: true, reconciled: true });
    expect(b.admitted).toHaveLength(0);
    expect(await b.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: true, sessionId: 'sess-crash', duplicate: true });
    expect(b.admitted).toHaveLength(0);
  });

  it('crash BEFORE the session started: the next process admits it exactly once more', async () => {
    const a = new HelperPlacementLedger(path.join(dir, 'helper-placement-requests.json'), MINI);
    a.begin(STUDIO, RID, placementPayloadHash(STUDIO, MINI, { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' }), 'helper-one', 'boot-A');
    const b = rig({ bootId: 'boot-B' });
    expect(await b.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: true, status: 'started', sessionId: 'sess-1', duplicate: false });
    expect(b.admitted).toHaveLength(1);
    expect(b.ledger.get(STUDIO, RID)).toMatchObject({ state: 'started', admissions: 2 });
    expect(await b.receiver.handle(cmd(), STUDIO)).toMatchObject({ duplicate: true });
    expect(b.admitted).toHaveLength(1);
  });

  it('crash with the session running and its record written late: re-admission meets the name check and reports it started', async () => {
    const a = new HelperPlacementLedger(path.join(dir, 'helper-placement-requests.json'), MINI);
    a.begin(STUDIO, RID, placementPayloadHash(STUDIO, MINI, { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' }), 'helper-one', 'boot-A');
    const sessions: Rig['sessions'] = [];
    // The record appears between the reconcile read and the admission's own name check.
    const b = rig({ bootId: 'boot-B', sessions, admit: () => { sessions.push({ id: 'sess-late', tmuxSession: 'echo-helper-one', name: 'helper-one', startedAtMs: Date.now() }); return refused('session-exists'); } });
    expect(await b.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: true, status: 'started', sessionId: 'sess-late', duplicate: true, reconciled: true });
    expect(b.ledger.get(STUDIO, RID)?.state).toBe('started');
  });

  it('re-admission that meets a same-name session it cannot tie to the row answers unconfirmed, never started or refused', async () => {
    const a = new HelperPlacementLedger(path.join(dir, 'helper-placement-requests.json'), MINI);
    a.begin(STUDIO, RID, placementPayloadHash(STUDIO, MINI, { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' }), 'helper-one', 'boot-A');
    // A session of that name from an hour BEFORE the row: someone else's.
    const b = rig({ bootId: 'boot-B', sessions: [{ id: 'sess-old', tmuxSession: 'echo-helper-one', name: 'helper-one', startedAtMs: Date.now() - 60 * 60_000 }], admit: () => refused('session-exists') });
    expect(await b.receiver.handle(cmd(), STUDIO)).toEqual({ ok: false, status: 'unconfirmed', requestId: RID, detail: 'session-exists-not-attributed' });
    expect(b.ledger.get(STUDIO, RID)?.state).toBe('admitting');
  });

  it('a same-name session begun long after the row is not this request\'s helper', async () => {
    const a = new HelperPlacementLedger(path.join(dir, 'helper-placement-requests.json'), MINI, () => Date.now() - 60 * 60_000);
    a.begin(STUDIO, RID, placementPayloadHash(STUDIO, MINI, { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' }), 'helper-one', 'boot-A');
    a.patch(STUDIO, RID, { admissions: 2 });
    const c = rig({ bootId: 'boot-C', sessions: [{ id: 'sess-later', tmuxSession: 'echo-helper-one', name: 'helper-one', startedAtMs: Date.now() }] });
    expect(await c.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'unconfirmed', detail: 'admission-interrupted-twice' });
  });

  it('an admission the request timeout cut off (408) is unknown, not a refusal', async () => {
    const r = rig({ admit: () => refused('http-408', 408) });
    expect(await r.receiver.handle(cmd(), STUDIO)).toEqual({ ok: false, status: 'unconfirmed', requestId: RID, detail: 'admission-timed-out' });
    expect(r.ledger.get(STUDIO, RID)?.state).toBe('admitting');
  });

  it('one origin may begin only so many new admissions a minute; duplicates and other origins are not counted', async () => {
    const r = rig({ perMinute: 2 });
    const id = (i: number) => `request-id-${String(i).padStart(16, '0')}`;
    expect(await r.receiver.handle(cmd({ requestId: id(1), name: 'h1' }), STUDIO)).toMatchObject({ status: 'started' });
    expect(await r.receiver.handle(cmd({ requestId: id(2), name: 'h2' }), STUDIO)).toMatchObject({ status: 'started' });
    expect(await r.receiver.handle(cmd({ requestId: id(3), name: 'h3' }), STUDIO)).toEqual({ ok: false, status: 'refused', requestId: id(3), code: 'origin-rate-limited', duplicate: false });
    expect(r.ledger.get(STUDIO, id(3))).toBeNull();
    expect(await r.receiver.handle(cmd({ requestId: id(1), name: 'h1' }), STUDIO)).toMatchObject({ status: 'started', duplicate: true });
    expect(await r.receiver.handle(cmd({ requestId: id(3), name: 'h3' }), 'm_laptop')).toMatchObject({ status: 'started', duplicate: false });
    expect(r.admitted).toHaveLength(3);
  });

  it('a request row that cannot be written is a definite refusal: nothing is admitted and no row claims otherwise', async () => {
    // The parent is a regular file, so no write (and no folder creation) can succeed there.
    fs.writeFileSync(path.join(dir, 'blocker'), 'x');
    const ledger = new HelperPlacementLedger(path.join(dir, 'blocker', 'requests.json'), MINI);
    const r = rig({ ledger });
    expect(await r.receiver.handle(cmd(), STUDIO)).toEqual({ ok: false, status: 'refused', requestId: RID, code: 'ledger-write-failed', duplicate: false });
    expect(r.admitted).toHaveLength(0);
    expect(ledger.get(STUDIO, RID)).toBeNull();
  });

  it('a second interrupted admission is not tried a third time', async () => {
    const a = new HelperPlacementLedger(path.join(dir, 'helper-placement-requests.json'), MINI);
    a.begin(STUDIO, RID, placementPayloadHash(STUDIO, MINI, { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' }), 'helper-one', 'boot-A');
    a.patch(STUDIO, RID, { admissions: 2 });
    const c = rig({ bootId: 'boot-C' });
    expect(await c.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'unconfirmed', detail: 'admission-interrupted-twice' });
    expect(c.admitted).toHaveLength(0);
  });

  it('on a first admission, an existing session of that name is an ordinary refusal (not this request)', async () => {
    const r = rig({ admit: () => refused('session-exists') });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'session-exists' });
  });

  it('admission that throws leaves the row admitting and answers unconfirmed', async () => {
    const r = rig({ admit: () => { throw new Error('loopback exploded'); } });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'unconfirmed', detail: 'loopback exploded' });
    expect(r.ledger.get(STUDIO, RID)?.state).toBe('admitting');
  });
});

/** Writes a full ledger of admitting rows in one go; begin() would rewrite the growing file for every row. */
function writeFullLedger(file: string, origin: string, atMs: number): void {
  const rows: Record<string, PlacementRequestRow> = {};
  for (let i = 0; i < PLACEMENT_LEDGER_MAX; i++) {
    const requestId = `request-id-${String(i).padStart(16, '0')}`;
    rows[HelperPlacementLedger.key(origin, requestId)] = { origin, recipient: MINI, requestId, payloadHash: 'h', name: `n${i}`, state: 'admitting', at: new Date(atMs).toISOString(), bootId: 'boot', admissions: 1 };
  }
  fs.writeFileSync(file, JSON.stringify({ v: 1, recipient: MINI, rows }));
}

describe('the ledger', () => {
  it('drops only settled rows past their keep time when full; a recent outcome and every admitting row are kept', () => {
    let nowMs = Date.parse('2026-12-12T10:00:00Z');
    writeFullLedger(path.join(dir, 'l.json'), STUDIO, nowMs);
    const l = new HelperPlacementLedger(path.join(dir, 'l.json'), MINI, () => nowMs);
    expect(l.isFull()).toBe(true);
    // Settled just now: a delayed retry must still find it, so it is not dropped and the ledger stays full.
    l.patch(STUDIO, 'request-id-0000000000000000', { state: 'started', settledAt: new Date(nowMs).toISOString() });
    expect(l.isFull()).toBe(true);
    expect(l.get(STUDIO, 'request-id-0000000000000000')?.state).toBe('started');
    // Past the keep time it may go, and only it.
    nowMs += PLACEMENT_ROW_MIN_KEEP_MS + 1;
    expect(l.isFull()).toBe(false);
    expect(l.get(STUDIO, 'request-id-0000000000000000')).toBeNull();
    expect(l.get(STUDIO, 'request-id-0000000000000001')?.state).toBe('admitting');
  });

  it('a row still admitting after a day is droppable, so unconfirmed outcomes cannot fill the table for good', () => {
    let nowMs = Date.parse('2026-12-12T10:00:00Z');
    writeFullLedger(path.join(dir, 'l2.json'), STUDIO, nowMs);
    const l = new HelperPlacementLedger(path.join(dir, 'l2.json'), MINI, () => nowMs);
    nowMs += PLACEMENT_UNSETTLED_KEEP_MS - 1;
    expect(l.isFull()).toBe(true);
    nowMs += 2;
    expect(l.isFull()).toBe(false);
    expect(l.size()).toBe(PLACEMENT_LEDGER_MAX - 1);
  });

  it('a full ledger refuses a new request and admits nothing', async () => {
    writeFullLedger(path.join(dir, 'helper-placement-requests.json'), 'm_laptop', Date.now());
    const r = rig();
    expect(r.ledger.size()).toBe(PLACEMENT_LEDGER_MAX);
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'ledger-full' });
    expect(r.admitted).toHaveLength(0);
  });

  it('a corrupt file is kept aside and the receiver refuses rather than forgetting what it admitted', async () => {
    const file = path.join(dir, 'helper-placement-requests.json');
    fs.writeFileSync(file, '{not json');
    const r = rig();
    expect(r.ledger.loadError).toBeTruthy();
    expect(fs.readdirSync(dir).some((f) => f.startsWith('helper-placement-requests.json.corrupt-'))).toBe(true);
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'ledger-unreadable' });
    expect(r.admitted).toHaveLength(0);
  });

  it('the file is owner-only', async () => {
    const r = rig();
    await r.receiver.handle(cmd(), STUDIO);
    expect(fs.statSync(path.join(dir, 'helper-placement-requests.json')).mode & 0o777).toBe(0o600);
  });

  it('the ledger is stamped with its own machine, and each row names the recipient that admitted it', async () => {
    const r = rig();
    await r.receiver.handle(cmd(), STUDIO);
    const disk = JSON.parse(fs.readFileSync(path.join(dir, 'helper-placement-requests.json'), 'utf8'));
    expect(disk.recipient).toBe(MINI);
    expect(r.ledger.get(STUDIO, RID)).toMatchObject({ origin: STUDIO, recipient: MINI, state: 'started' });
  });

  it('receiver-local authority: a ledger written by another machine is never read as this machine\'s outcomes, and is not overwritten', async () => {
    const file = path.join(dir, 'helper-placement-requests.json');
    // A copy restored or synced from the Studio, holding a "started" outcome for this request id.
    const foreign = JSON.stringify({ v: 1, recipient: STUDIO, rows: { [`${STUDIO}\n${RID}`]: { origin: STUDIO, recipient: STUDIO, requestId: RID, payloadHash: 'x', name: 'helper-one', state: 'started', at: new Date().toISOString(), bootId: 'b', admissions: 1, sessionId: 'forged' } } });
    fs.writeFileSync(file, foreign);
    const r = rig();
    expect(r.ledger.loadError).toBe('ledger-of-another-machine');
    expect(r.ledger.get(STUDIO, RID)).toBeNull();
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ ok: false, status: 'refused', code: 'ledger-unreadable', error: 'ledger-of-another-machine' });
    expect(r.admitted).toHaveLength(0);
    expect(fs.readFileSync(file, 'utf8')).toBe(foreign);
  });

  it('a ledger with no machine stamp is treated the same way (never trusted as this machine\'s)', () => {
    const file = path.join(dir, 'helper-placement-requests.json');
    fs.writeFileSync(file, JSON.stringify({ v: 1, rows: {} }));
    expect(new HelperPlacementLedger(file, MINI).loadError).toBe('ledger-of-another-machine');
  });

  it('a receiver handed a ledger bound to a different machine id refuses', async () => {
    const r = rig({ ledger: new HelperPlacementLedger(path.join(dir, 'other.json'), STUDIO) });
    expect(await r.receiver.handle(cmd(), STUDIO)).toMatchObject({ code: 'ledger-unreadable', error: 'ledger-of-another-machine' });
    expect(r.admitted).toHaveLength(0);
  });
});

describe('the sender', () => {
  const body = { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' };
  const noSleep = async () => {};

  it('sends only the accepted fields under one request id and reads a started answer', async () => {
    const sent: HelperPlacementCommand[] = [];
    const out = await forwardSignedPlacement({
      machineId: MINI, body: { ...body, framework: 'claude-code' }, requestId: RID, sleep: noSleep,
      send: async (_id, c) => { sent.push(c); return { status: 200, ok: true, result: { ok: true, status: 'started', requestId: RID, name: 'helper-one', sessionId: 'sess-9', tmuxSession: 'echo-helper-one', duplicate: false } }; },
    });
    expect(sent).toEqual([{ type: 'helper-placement', requestId: RID, name: 'helper-one', prompt: 'do the work', workWeight: 'standard', framework: 'claude-code' }]);
    expect(out).toEqual({ kind: 'started', status: 201, body: { name: 'helper-one', requestId: RID, placedVia: 'signed', id: 'sess-9', tmuxSession: 'echo-helper-one' } });
  });

  it('lost reply: retries with the SAME request id and takes the recorded outcome', async () => {
    const ids: string[] = [];
    let n = 0;
    const out = await forwardSignedPlacement({
      machineId: MINI, body, sleep: noSleep,
      send: async (_id, c) => {
        ids.push(c.requestId);
        if (++n === 1) { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
        return { status: 200, ok: true, result: { ok: true, status: 'started', requestId: c.requestId, name: 'helper-one', sessionId: 'sess-1', tmuxSession: null, duplicate: true } };
      },
    });
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    expect(out).toMatchObject({ kind: 'started', body: { id: 'sess-1' } });
  });

  it('every reply lost: unconfirmed after the attempts, never a second request id', async () => {
    const ids = new Set<string>();
    const out = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, attempts: 3, send: async (_id, c) => { ids.add(c.requestId); throw new Error('socket hang up'); } });
    expect(out).toEqual({ kind: 'unconfirmed', status: null, detail: 'socket hang up' });
    expect(ids.size).toBe(1);
  });

  it('a mesh-level rejection is a definite refusal and is not retried', async () => {
    for (const [status, reason] of [[401, 'wrong-recipient'], [401, 'unknown-sender'], [403, 'claim-unauthorized'], [409, 'below-minimum-build'], [501, 'no-handler']] as const) {
      let calls = 0;
      const out = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: async (): Promise<MeshRpcClientResult> => { calls++; return { status, ok: false, reason }; } });
      expect(out).toMatchObject({ kind: 'refused', status, code: `mesh:${reason}` });
      expect(calls).toBe(1);
    }
  });

  it('an untyped failure (a timeout middleware 408, a bare 4xx) proves nothing: unconfirmed, and the same id is asked again', async () => {
    const ids: string[] = [];
    const out = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: async (_id, c): Promise<MeshRpcClientResult> => { ids.push(c.requestId); return { status: 408, ok: false }; } });
    expect(out).toEqual({ kind: 'unconfirmed', status: 408, detail: 'http-408' });
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it('by default asks twice with 12 s each, which ends inside the 30 s the waiting route has', async () => {
    const timeouts: number[] = [];
    const waits: number[] = [];
    await forwardSignedPlacement({ machineId: MINI, body, sleep: async (ms) => { waits.push(ms); }, send: async (_id, _c, t) => { timeouts.push(t); throw new Error('socket hang up'); } });
    expect(timeouts).toEqual([12_000, 12_000]);
    expect(waits).toEqual([2_000]);
    expect(timeouts.reduce((a, b) => a + b, 0) + waits.reduce((a, b) => a + b, 0)).toBeLessThan(30_000);
  });

  it('a rejection AFTER an unanswered attempt is not a definite refusal: the helper may already be running', async () => {
    let n = 0;
    const out = await forwardSignedPlacement({
      machineId: MINI, body, sleep: noSleep,
      send: async (): Promise<MeshRpcClientResult> => { if (++n === 1) throw new Error('socket hang up'); return { status: 409, ok: false, reason: 'below-minimum-build' }; },
    });
    expect(out).toEqual({ kind: 'unconfirmed', status: 409, detail: 'mesh:below-minimum-build after an unanswered attempt' });
  });

  it('waits longer before each further attempt', async () => {
    const waits: number[] = [];
    await forwardSignedPlacement({ machineId: MINI, body, attempts: 3, sleep: async (ms) => { waits.push(ms); }, send: async () => { throw new Error('socket hang up'); } });
    expect(waits).toEqual([2_000, 4_000]);
  });

  it('no mesh address: nothing was sent, answered no-address (the only answer a local start may follow)', async () => {
    const out = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: async () => { throw new Error(NO_MESH_ADDRESS); } });
    expect(out).toBe('no-address');
  });

  it('a body with a field that cannot travel is refused before anything is sent', async () => {
    let calls = 0;
    const out = await forwardSignedPlacement({ machineId: MINI, body: { ...body, topicId: 7 }, sleep: noSleep, send: async () => { calls++; return { status: 200, ok: true, result: {} }; } });
    expect(out).toMatchObject({ kind: 'refused', code: 'malformed' });
    expect(calls).toBe(0);
  });

  it('reads refusals and unreadable answers', () => {
    expect(placementAnswerToOutcome({ ok: false, status: 'refused', requestId: RID, code: 'admission-refused', error: 'admission-refused (load): busy', targetStatus: 409, duplicate: false }))
      .toEqual({ kind: 'refused', status: 409, body: { error: 'admission-refused (load): busy', code: 'admission-refused', placedVia: 'signed' }, code: 'admission-refused' });
    expect(placementAnswerToOutcome({ ok: false, status: 'unconfirmed', requestId: RID, detail: 'admission-outcome-unknown' })).toEqual({ kind: 'unconfirmed', status: null, detail: 'admission-outcome-unknown' });
    expect(placementAnswerToOutcome(undefined)).toEqual({ kind: 'unconfirmed', status: null, detail: 'unreadable-placement-answer' });
    expect(placementAnswerToOutcome({ ok: true })).toEqual({ kind: 'unconfirmed', status: null, detail: 'unreadable-placement-answer' });
  });

  it('end to end against a real receiver: the first reply is lost after admission, and exactly one session starts', async () => {
    const r = rig();
    let n = 0;
    const out = await forwardSignedPlacement({
      machineId: MINI, body, sleep: noSleep,
      send: async (_id, c) => {
        const result = await r.receiver.handle(c, STUDIO);
        if (++n === 1) throw new Error('reply lost on the way back');
        return { status: 200, ok: true, result };
      },
    });
    expect(out).toMatchObject({ kind: 'started', body: { id: 'sess-1', placedVia: 'signed' } });
    expect(r.admitted).toHaveLength(1);
  });

  it('wrong-recipient style rejection on a reconcile (afterUnanswered) is never read as a refusal', async () => {
    const out = await forwardSignedPlacement({ machineId: MINI, body, requestId: RID, afterUnanswered: true, attempts: 1, sleep: noSleep, send: async (): Promise<MeshRpcClientResult> => ({ status: 403, ok: false, reason: 'wrong-recipient' }) });
    expect(out).toMatchObject({ kind: 'unconfirmed' });
  });

  it('reconcile under the SAME request id after every reply was lost: the receiver answers its recorded outcome, one session', async () => {
    const r = rig();
    const ids: string[] = [];
    const lossy = async (_id: string, c: HelperPlacementCommand): Promise<MeshRpcClientResult> => { ids.push(c.requestId); await r.receiver.handle(c, STUDIO); throw new Error('reply lost'); };
    const first = await forwardSignedPlacement({ machineId: MINI, body, requestId: RID, sleep: noSleep, send: lossy });
    expect(first).toMatchObject({ kind: 'unconfirmed' });
    const again = await forwardSignedPlacement({ machineId: MINI, body, requestId: RID, afterUnanswered: true, attempts: 1, sleep: noSleep, send: async (_id, c) => ({ status: 200, ok: true, result: await r.receiver.handle(c, STUDIO) }) });
    expect(again).toMatchObject({ kind: 'started', body: { id: 'sess-1' } });
    expect(new Set(ids)).toEqual(new Set([RID]));
    expect(r.admitted).toHaveLength(1);
  });
});

describe('the origin with the signed transport: no local launch on an unsigned answer (SEC-114)', () => {
  let sdir: string;
  let svc: AgentSessionPlacementService;
  let peerSessions: unknown[];
  const GIB = 1024 ** 3;
  const cap = (id: string, lpc: number) => ({
    machineId: id, nickname: id, online: true, activeSessionCount: 1, maxSessions: 25, loadVerdict: 'ok', loadReportAgeMs: 1000,
    loadReport: { bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin', cores: 16, totalMemBytes: 64 * GIB, loadPerCore: lpc, cpuIdlePct: 40, memAvailablePct: 40, memPressureNative: 'normal', eventLoopLagP99Ms: 5, sessionsActive: 1, sessionsMax: 25, spawnCapSaturated: false, testRunnerSaturated: false, verdict: 'ok', uptimeS: 1000 },
  }) as unknown as MachineCapacity;
  const decision = () => decideAgentSessionPlacement({ capacities: [cap(STUDIO, 1.8), cap(MINI, 0.2)], selfMachineId: STUDIO, workWeight: 'standard', signedPlacement: (id) => id === MINI });
  const place = (forward: (id: string, b: Record<string, unknown>) => Promise<ForwardOutcome | 'no-address'>, reconcileSame?: () => Promise<ForwardOutcome | 'no-address'>) =>
    svc.placeLive({ name: 'helper-one', weight: 'standard', body: { name: 'helper-one', prompt: 'p', workWeight: 'standard' }, decision, forward, transport: 'signed', reconcileReads: 1, reconcileGapMs: 0, ...(reconcileSame ? { reconcileSame } : {}) });

  beforeEach(() => {
    sdir = fs.mkdtempSync(path.join(os.tmpdir(), 'shp-origin-'));
    peerSessions = [];
    agentSessionReservations.clear();
    svc = new AgentSessionPlacementService({
      store: new AgentSessionPlacementStore(path.join(sdir, 'p.json')),
      logPath: path.join(sdir, 'logs', 'asp.jsonl'),
      readPeerSessions: async () => peerSessions,
      raiseAttention: () => {},
      nickname: (id) => (id === MINI ? 'Mini' : null),
      sleep: async () => {},
    });
  });
  afterEach(() => SafeFsExecutor.safeRmSync(sdir, { recursive: true, force: true, operation: 'tests/unit/signed-helper-placement.test.ts' }));

  it('capacity refusal AUTHENTICATED by the receiver\'s receipt: answered refused, never started locally, name and reservation released', async () => {
    const r = await place(async () => ({ ...refused('session-capacity-refused'), authenticated: true, recorded: true }));
    expect(r).toMatchObject({ kind: 'respond', status: 409, body: { code: 'peer-refused', peerCode: 'session-capacity-refused', placementOutcome: 'refused' } });
    expect(r.kind).not.toBe('local');
    expect(agentSessionReservations.count(MINI)).toBe(0);
    expect(svc.deps.store.get('helper-one')).toBeNull();
    expect(fs.readFileSync(path.join(sdir, 'logs', 'asp.jsonl'), 'utf8')).toContain('"transport":"signed"');
  });

  it('UNSIGNED initial refusal (Identity 05:14): the name and the reservation are kept, 202 unconfirmed, no local start', async () => {
    const r = await place(async () => refused('session-capacity-refused'));
    expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed', detail: 'refusal-not-authenticated:session-capacity-refused' } });
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'pending', machineId: MINI, awaitingAuthenticatedOutcome: true });
    expect(agentSessionReservations.count(MINI)).toBe(1);
    // The held name is read-only: the same name is not placed or started again.
    let sent = 0;
    const again = await place(async () => { sent++; return started(); });
    expect(again).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expect(sent).toBe(0);
    expect(fs.readFileSync(path.join(sdir, 'logs', 'asp.jsonl'), 'utf8')).toContain('refusal-unauthenticated:peer-refused:session-capacity-refused');
  });

  it('a typed mesh rejection (wrong recipient, unauthorized sender) is unsigned: held, never followed by a local start', async () => {
    for (const code of ['mesh:wrong-recipient', 'mesh:claim-unauthorized', 'origin-not-authorized', 'scope-not-authorized']) {
      svc = new AgentSessionPlacementService({ ...svc.deps, store: new AgentSessionPlacementStore(path.join(sdir, `p-${Math.random()}.json`)) });
      const r = await place(async () => refused(code, 403));
      expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
      expect(r.kind).not.toBe('local');
      expect(svc.deps.store.get('helper-one')?.awaitingAuthenticatedOutcome).toBe(true);
    }
  });

  it('nothing sent (no mesh address) is the one case that starts the helper locally', async () => {
    const r = await place(async () => 'no-address');
    expect(r).toMatchObject({ kind: 'local', outcome: 'local-fallback', reason: 'target-unreachable' });
  });

  it('lost response: the same request id is asked again and its recorded, SIGNED "started" is taken; no local start', async () => {
    let asked = 0;
    const r = await place(async () => unknown(), async () => { asked++; return { ...started('sess-9'), authenticated: true, recorded: true }; });
    expect(asked).toBe(1);
    expect(r).toMatchObject({ kind: 'respond', status: 201, body: { placementOutcome: 'peer', id: 'sess-9' } });
  });

  it('Identity 05:44: an UNSIGNED "started" on the same-id re-ask is not terminal: 202, pending, re-ask kept, no session id recorded', async () => {
    const r = await place(async () => unknown(), async () => started('sess-9'));
    expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'pending', awaitingAuthenticatedOutcome: true });
    expect(svc.deps.store.get('helper-one')?.sessionId).toBeUndefined();
    expect(svc.hasSameIdReconciler('helper-one')).toBe(true);
    expect(agentSessionReservations.count(MINI)).toBe(1);
  });

  it('the reconcile answers an AUTHENTICATED refusal: refused, name released, no local start', async () => {
    const r = await place(async () => unknown(), async () => ({ ...refused('session-capacity-refused'), authenticated: true, recorded: true }));
    expect(r).toMatchObject({ kind: 'respond', status: 409, body: { placementOutcome: 'refused' } });
    expect(svc.deps.store.get('helper-one')).toBeNull();
  });

  it('the reconcile answers an UNSIGNED refusal: still held, 202, no local start', async () => {
    const r = await place(async () => unknown(), async () => refused('session-capacity-refused'));
    expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'pending', awaitingAuthenticatedOutcome: true });
    expect(svc.hasSameIdReconciler('helper-one')).toBe(true);
  });

  it('the reconcile is also unknown (or throws, or says no address): 202 unconfirmed, no local start, the name stays read-only', async () => {
    for (const again of [async () => unknown(), async () => { throw new Error('boom'); }, async () => 'no-address' as const]) {
      svc = new AgentSessionPlacementService({ ...svc.deps, store: new AgentSessionPlacementStore(path.join(sdir, `p-${Math.random()}.json`)) });
      const r = await place(async () => unknown(), again as () => Promise<ForwardOutcome | 'no-address'>);
      expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    }
  });

  it('end to end with a real receiver: first reply lost, reconcile under the same id, exactly one session on the receiver', async () => {
    const rr = rig({ signs: true });
    const send = async (_id: string, c: HelperPlacementCommand): Promise<MeshRpcClientResult> => ({ status: 200, ok: true, result: await rr.receiver.handle(c, STUDIO) });
    let n = 0;
    const lossy = async (id: string, c: HelperPlacementCommand) => { const res = await send(id, c); if (++n <= 2) throw new Error('reply lost'); return res; };
    const r = await place(
      (machineId, b) => forwardSignedPlacement({ machineId, body: b, requestId: RID, receipts: studioReceipts, sleep: async () => {}, send: lossy }),
      () => forwardSignedPlacement({ machineId: MINI, body: { name: 'helper-one', prompt: 'p', workWeight: 'standard' }, requestId: RID, receipts: studioReceipts, afterUnanswered: true, attempts: 1, sleep: async () => {}, send }),
    );
    expect(r).toMatchObject({ kind: 'respond', status: 201, body: { placementOutcome: 'peer', id: 'sess-1' } });
    expect(rr.admitted).toHaveLength(1);
  });
});

describe('the placement selectors with the signed transport seam', () => {
  const GIB = 1024 ** 3;
  function row(id: string, lpc: number, over: Partial<MachineCapacity> = {}): MachineCapacity {
    return {
      machineId: id, nickname: id, online: true, clockSkewStatus: 'ok', activeSessionCount: 1, maxSessions: 10,
      loadReport: { bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin', cores: 16, totalMemBytes: 64 * GIB, loadPerCore: lpc, cpuIdlePct: 50, memAvailablePct: 50, memPressureNative: 'normal', eventLoopLagP99Ms: 5, sessionsActive: 1, sessionsMax: 10, spawnCapSaturated: false, testRunnerSaturated: false, verdict: 'ok', uptimeS: 100 },
      loadReportAgeMs: 5_000, loadVerdict: 'ok', loadAvg: lpc * 16, ...over,
    } as MachineCapacity;
  }
  const busySelf = row(STUDIO, 1.6, { loadVerdict: 'saturated' });
  const capacities = [busySelf, row(MINI, 0.1)];

  it('seam absent: a peer that refused this machine\'s bearer is left out, as before', () => {
    peerAuthRefusals.recordRefused(MINI, 403);
    const d = decideAgentSessionPlacement({ capacities, selfMachineId: STUDIO, workWeight: 'standard' });
    expect(d.target).toBeNull();
    expect(d.peers[0]).toMatchObject({ eligible: false, reason: 'refuses-this-machine-calls' });
  });

  it('seam present and the peer advertises the verb: a refused bearer read elsewhere does not exclude it', () => {
    peerAuthRefusals.recordRefused(MINI, 403);
    const d = decideAgentSessionPlacement({ capacities, selfMachineId: STUDIO, workWeight: 'standard', signedPlacement: (id) => id === MINI });
    expect(d.target).toBe(MINI);
    const p = previewPlacement({ capacities, selfMachineId: STUDIO, workWeight: 'standard', signedPlacement: (id) => id === MINI });
    expect(p.machines.find((m) => m.machineId === MINI)).toMatchObject({ eligible: true });
  });

  it('seam present and the peer does not advertise the verb: it is unavailable for remote placement', () => {
    const d = decideAgentSessionPlacement({ capacities, selfMachineId: STUDIO, workWeight: 'standard', signedPlacement: () => false });
    expect(d.target).toBeNull();
    expect(d.reason).toBe('no-eligible-peer');
    expect(d.peers[0]).toMatchObject({ eligible: false, reason: NO_SIGNED_PLACEMENT_REASON });
    const p = previewPlacement({ capacities, selfMachineId: STUDIO, workWeight: 'standard', signedPlacement: () => false });
    expect(p.machines.find((m) => m.machineId === MINI)).toMatchObject({ eligible: false, why: NO_SIGNED_PLACEMENT_REASON });
    expect(p.decision.chosenMachine).not.toBe(MINI);
    // This machine itself is never judged by the seam.
    expect(p.machines.find((m) => m.machineId === STUDIO)?.why).not.toBe(NO_SIGNED_PLACEMENT_REASON);
  });

  it('a capability read that throws counts as not advertised', () => {
    const d = decideAgentSessionPlacement({ capacities, selfMachineId: STUDIO, workWeight: 'standard', signedPlacement: () => { throw new Error('registry gone'); } });
    expect(d.target).toBeNull();
    expect(d.peers[0].reason).toBe(NO_SIGNED_PLACEMENT_REASON);
  });
});

describe('the signed terminal receipt (Identity follow-up 05:14)', () => {
  const p: HelperPlacementPayload = { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' };
  const hash = placementPayloadHash(STUDIO, MINI, p);
  const expectFor = (over: Partial<{ origin: string; recipient: string; requestId: string; payloadHash: string }> = {}) => ({ origin: STUDIO, recipient: MINI, requestId: RID, payloadHash: hash, verify: registryVerify, ...over });

  it('the receiver signs a recorded refusal and a start; both verify for this request only', async () => {
    const r = rig({ signs: true, admit: () => refused('session-capacity-refused') });
    const a = await r.receiver.handle(cmd(), STUDIO);
    expect(a).toMatchObject({ status: 'refused', receipt: { origin: STUDIO, recipient: MINI, requestId: RID, payloadHash: hash, status: 'refused', code: 'session-capacity-refused', ledger: true } });
    expect(verifyPlacementReceipt(a, expectFor())).toMatchObject({ status: 'refused', ledger: true });
    const s2 = rig({ signs: true, ledger: new HelperPlacementLedger(path.join(dir, 'second.json'), MINI) });
    const b = await s2.receiver.handle(cmd({ requestId: RID2 }), STUDIO);
    expect(verifyPlacementReceipt(b, expectFor({ requestId: RID2 }))).toMatchObject({ status: 'started', ledger: true, sessionId: 'sess-1' });
    expect(s2.admitted).toHaveLength(1);
  });

  it('a receipt for another origin, recipient, request id or payload is not this request\'s outcome', async () => {
    const a = await rig({ signs: true, admit: () => refused('session-capacity-refused') }).receiver.handle(cmd(), STUDIO);
    expect(verifyPlacementReceipt(a, expectFor({ origin: 'm_laptop' }))).toBeNull();
    expect(verifyPlacementReceipt(a, expectFor({ recipient: 'm_laptop' }))).toBeNull();
    expect(verifyPlacementReceipt(a, expectFor({ requestId: RID2 }))).toBeNull();
    expect(verifyPlacementReceipt(a, expectFor({ payloadHash: placementPayloadHash(STUDIO, MINI, { ...p, prompt: 'other' }) }))).toBeNull();
  });

  it('a forged or altered receipt does not verify: signed by another key, edited after signing, or riding on a different answer', async () => {
    const a = await rig({ signs: true, admit: () => refused('session-capacity-refused') }).receiver.handle(cmd(), STUDIO) as { receipt: PlacementReceipt; receiptSignature: string; status: string };
    const forged = { ...a, receiptSignature: edSign(placementReceiptCanonical(a.receipt), KEYS.other.privateKey) };
    expect(verifyPlacementReceipt(forged, expectFor())).toBeNull();
    expect(verifyPlacementReceipt({ ...a, receipt: { ...a.receipt, code: 'other' } }, expectFor())).toBeNull();
    expect(verifyPlacementReceipt({ ...a, status: 'started' }, expectFor())).toBeNull();
    expect(verifyPlacementReceipt({ ...a, receiptSignature: undefined }, expectFor())).toBeNull();
    expect(verifyPlacementReceipt({ ...a }, { ...expectFor(), verify: () => { throw new Error('registry unreadable'); } })).toBeNull();
  });

  it('an unconfirmed answer is never signed; a receiver without a signer signs nothing', async () => {
    const u = await rig({ signs: true, admit: () => unknown() }).receiver.handle(cmd(), STUDIO);
    expect(u).toMatchObject({ status: 'unconfirmed' });
    expect((u as { receipt?: unknown }).receipt).toBeUndefined();
    const n = await rig({ admit: () => refused('session-capacity-refused'), ledger: new HelperPlacementLedger(path.join(dir, 'unsigned.json'), MINI) }).receiver.handle(cmd(), STUDIO);
    expect((n as { receipt?: unknown }).receipt).toBeUndefined();
  });

  it('a refusal before the ledger row (origin not listed) is signed with ledger: false', async () => {
    const a = await rig({ signs: true, policy: () => policyOf({ origins: ['m_laptop'] }) }).receiver.handle(cmd(), STUDIO);
    expect(a).toMatchObject({ status: 'refused', code: 'origin-not-authorized', receipt: { ledger: false, requestId: RID } });
    expect(verifyPlacementReceipt(a, expectFor())).toMatchObject({ status: 'refused', ledger: false });
  });

  it('review round 3: a refusal while the request\'s row is still admitting (policy flipped off) is not signed', async () => {
    let on = true;
    const ledger = new HelperPlacementLedger(path.join(dir, 'flip.json'), MINI);
    const receiver = new HelperPlacementReceiver({
      policy: () => policyOf({ enabled: on }), selfMachineId: MINI, bootId: 'b', ledger,
      admit: async () => unknown(), findSession: () => null, signReceipt: (c) => edSign(c, KEYS[MINI].privateKey),
    });
    expect(await receiver.handle(cmd(), STUDIO)).toMatchObject({ status: 'unconfirmed' });
    on = false;
    const a = await receiver.handle(cmd(), STUDIO);
    expect(a).toMatchObject({ status: 'refused', code: 'signed-placement-off' });
    expect((a as { receipt?: unknown }).receipt).toBeUndefined();
  });

  it('review round 3: after an ANSWERED unconfirmed attempt, a pre-ledger refusal on the next attempt is not final', async () => {
    const off = rig({ signs: true, policy: () => policyOf({ origins: ['m_laptop'] }), ledger: new HelperPlacementLedger(path.join(dir, 'answered.json'), MINI) });
    let n = 0;
    const out = await forwardSignedPlacement({
      machineId: MINI, body: { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' }, requestId: RID, receipts: studioReceipts, sleep: async () => {},
      send: async (_id, c) => (++n === 1
        ? { status: 200, ok: true, result: { ok: false, status: 'unconfirmed', requestId: RID, detail: 'admission-timed-out' } }
        : { status: 200, ok: true, result: await off.receiver.handle(c, STUDIO) }),
    });
    expect(out).toMatchObject({ kind: 'refused', code: 'origin-not-authorized', authenticated: false });
  });

  it('review round 3: a signed start is authenticated only for the session id the receipt signed', async () => {
    const r = rig({ signs: true, ledger: new HelperPlacementLedger(path.join(dir, 'sid.json'), MINI) });
    const a = await r.receiver.handle(cmd(), STUDIO) as Record<string, unknown>;
    const exp = { ...expectFor(), verify: registryVerify };
    expect(placementAnswerToOutcome(a, exp)).toMatchObject({ kind: 'started', authenticated: true });
    const swapped = placementAnswerToOutcome({ ...a, sessionId: 'someone-else' }, exp);
    expect((swapped as { authenticated?: boolean }).authenticated).toBeUndefined();
  });

  it('a signer that throws leaves the answer unsigned (and unchanged)', async () => {
    const ledger = new HelperPlacementLedger(path.join(dir, 'l.json'), MINI);
    const receiver = new HelperPlacementReceiver({ policy: () => policyOf(), selfMachineId: MINI, bootId: 'b', ledger, admit: async () => refused('session-capacity-refused'), findSession: () => null, signReceipt: () => { throw new Error('key unreadable'); } });
    const a = await receiver.handle(cmd(), STUDIO);
    expect(a).toMatchObject({ status: 'refused', code: 'session-capacity-refused' });
    expect((a as { receipt?: unknown }).receipt).toBeUndefined();
  });

  it('the sender marks a verified outcome authenticated; a pre-ledger refusal after an unanswered attempt is not', async () => {
    const r = rig({ signs: true, admit: () => refused('session-capacity-refused') });
    const body = { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' };
    const a = await forwardSignedPlacement({ machineId: MINI, body, requestId: RID, receipts: studioReceipts, sleep: async () => {}, send: async (_id, c) => ({ status: 200, ok: true, result: await r.receiver.handle(c, STUDIO) }) });
    expect(a).toMatchObject({ kind: 'refused', authenticated: true, recorded: true });
    // Without receipts configured, nothing is authenticated.
    const b = await forwardSignedPlacement({ machineId: MINI, body, requestId: RID, sleep: async () => {}, send: async (_id, c) => ({ status: 200, ok: true, result: await r.receiver.handle(c, STUDIO) }) });
    expect((b as { authenticated?: boolean }).authenticated).toBeUndefined();
    // Origin not listed (pre-ledger, ledger: false) answered only after a lost first attempt:
    // that first copy could still arrive later, so the refusal is not final.
    const off = rig({ signs: true, policy: () => policyOf({ origins: ['m_laptop'] }) });
    let n = 0;
    const c = await forwardSignedPlacement({ machineId: MINI, body, requestId: RID2, receipts: studioReceipts, sleep: async () => {}, send: async (_id, cm) => { if (++n === 1) throw new Error('reply lost'); return { status: 200, ok: true, result: await off.receiver.handle(cm, STUDIO) }; } });
    expect(c).toMatchObject({ kind: 'refused', code: 'origin-not-authorized', authenticated: false });
    // The same refusal on the first answered attempt is final.
    const d = await forwardSignedPlacement({ machineId: MINI, body, requestId: RID2, receipts: studioReceipts, sleep: async () => {}, send: async (_id, cm) => ({ status: 200, ok: true, result: await off.receiver.handle(cm, STUDIO) }) });
    expect(d).toMatchObject({ kind: 'refused', code: 'origin-not-authorized', authenticated: true, recorded: false });
  });
});

describe('retry after an unsigned initial refusal: same request id until an authenticated terminal outcome', () => {
  let sdir: string;
  let now: number;
  let peerSessions: unknown[];
  const attention: unknown[] = [];
  const GIB = 1024 ** 3;
  const cap = (id: string, lpc: number) => ({
    machineId: id, nickname: id, online: true, activeSessionCount: 1, maxSessions: 25, loadVerdict: 'ok', loadReportAgeMs: 1000,
    loadReport: { bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin', cores: 16, totalMemBytes: 64 * GIB, loadPerCore: lpc, cpuIdlePct: 40, memAvailablePct: 40, memPressureNative: 'normal', eventLoopLagP99Ms: 5, sessionsActive: 1, sessionsMax: 25, spawnCapSaturated: false, testRunnerSaturated: false, verdict: 'ok', uptimeS: 1000 },
  }) as unknown as MachineCapacity;
  const decision = () => decideAgentSessionPlacement({ capacities: [cap(STUDIO, 1.8), cap(MINI, 0.2)], selfMachineId: STUDIO, workWeight: 'standard', signedPlacement: (id) => id === MINI });
  const BODY = { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' };
  let svc: AgentSessionPlacementService;

  beforeEach(() => {
    sdir = fs.mkdtempSync(path.join(os.tmpdir(), 'shp-retry-'));
    now = Date.parse('2026-12-12T13:30:00Z');
    peerSessions = [];
    attention.length = 0;
    agentSessionReservations.clear();
    svc = new AgentSessionPlacementService({
      store: new AgentSessionPlacementStore(path.join(sdir, 'p.json'), () => now),
      logPath: path.join(sdir, 'logs', 'asp.jsonl'),
      readPeerSessions: async () => peerSessions,
      raiseAttention: (i) => { attention.push(i); },
      nickname: (id) => (id === MINI ? 'Mini' : null),
      now: () => now,
      sleep: async () => {},
    });
  });
  afterEach(() => SafeFsExecutor.safeRmSync(sdir, { recursive: true, force: true, operation: 'tests/unit/signed-helper-placement.test.ts' }));

  /** Origin wiring as the route builds it: one request id for the send and every re-ask. */
  const placeVia = (first: (c: HelperPlacementCommand) => Promise<MeshRpcClientResult>, later: (c: HelperPlacementCommand) => Promise<MeshRpcClientResult>) => {
    const ids: string[] = [];
    const run = svc.placeLive({
      name: 'helper-one', weight: 'standard', body: BODY, decision, transport: 'signed', reconcileReads: 1, reconcileGapMs: 0,
      forward: (machineId, b) => forwardSignedPlacement({ machineId, body: b, requestId: RID, receipts: studioReceipts, sleep: async () => {}, send: async (_id, c) => { ids.push(c.requestId); return first(c); } }),
      reconcileSame: () => forwardSignedPlacement({ machineId: MINI, body: BODY, requestId: RID, receipts: studioReceipts, afterUnanswered: true, attempts: 1, sleep: async () => {}, send: async (_id, c) => { ids.push(c.requestId); return later(c); } }),
    });
    return { run, ids };
  };
  const forgedRefusal = async (): Promise<MeshRpcClientResult> => ({ status: 200, ok: true, result: { ok: false, status: 'refused', requestId: RID, code: 'session-capacity-refused', duplicate: false } });

  it('forged unsigned refusal while the receiver did start it: held, the tick re-asks the same id, takes the signed start; one session, no local start', async () => {
    const r = rig({ signs: true });
    let calls = 0;
    // First: the real receiver admits it, but the answer that comes back is a forged, unsigned refusal.
    // In-request re-ask: also lost. Then the tick's re-ask reaches the receiver.
    const { run, ids } = placeVia(async (c) => { await r.receiver.handle(c, STUDIO); return forgedRefusal(); }, async (c) => {
      if (++calls === 1) throw new Error('reply lost');
      return { status: 200, ok: true, result: await r.receiver.handle(c, STUDIO) };
    });
    const out = await run;
    expect(out).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'pending', awaitingAuthenticatedOutcome: true });
    now += PENDING_RECHECK_MS + 1;
    await svc.tick();
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'live', sessionId: 'sess-1' });
    expect(svc.hasSameIdReconciler('helper-one')).toBe(false);
    expect(r.admitted).toHaveLength(1);
    expect(new Set(ids)).toEqual(new Set([RID]));
  });

  it('unsigned refusal, then the tick re-ask gets the receiver\'s signed recorded refusal: only then are the name and reservation released', async () => {
    const r = rig({ signs: true, admit: () => refused('session-capacity-refused') });
    let reask = 0;
    const { run, ids } = placeVia(async (c) => { await r.receiver.handle(c, STUDIO); return forgedRefusal(); }, async (c) => {
      if (++reask === 1) return forgedRefusal();
      return { status: 200, ok: true, result: await r.receiver.handle(c, STUDIO) };
    });
    expect(await run).toMatchObject({ status: 202 });
    expect(svc.deps.store.get('helper-one')).not.toBeNull();
    expect(agentSessionReservations.count(MINI)).toBe(1);
    // A tick inside the recheck gap asks nothing.
    await svc.tick();
    expect(reask).toBe(1);
    now += PENDING_RECHECK_MS + 1;
    await svc.tick();
    expect(reask).toBe(2);
    expect(svc.deps.store.get('helper-one')).toBeNull();
    expect(agentSessionReservations.count(MINI)).toBe(0);
    expect(r.admitted).toHaveLength(1);
    expect(new Set(ids)).toEqual(new Set([RID]));
  });

  it('Identity 05:44: an UNSIGNED start from the tick re-ask keeps the entry pending (never live), and an empty session list never frees it', async () => {
    let reask = 0;
    const { run } = placeVia(async () => forgedRefusal(), async () => (++reask === 1
      ? forgedRefusal()
      : { status: 200, ok: true, result: { ok: true, status: 'started', requestId: RID, name: 'helper-one', sessionId: 'sess-x', tmuxSession: 'echo-helper-one', duplicate: true } }));
    expect(await run).toMatchObject({ status: 202 });
    now += PENDING_RECHECK_MS + 1;
    await svc.tick();
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'pending', awaitingAuthenticatedOutcome: true });
    expect(svc.deps.store.get('helper-one')?.sessionId).toBeUndefined();
    for (let t = 0; t < 3; t++) { now += 11 * 60_000; await svc.tick(); }
    // The window ended without a receipt: held as unknown, never live, never freed.
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'unknown', awaitingAuthenticatedOutcome: true });
  });

  it('a signed refusal for ANOTHER request does not release this name', async () => {
    const other = rig({ signs: true, admit: () => refused('session-capacity-refused') });
    const otherAnswer = await other.receiver.handle(cmd({ requestId: RID2 }), STUDIO);
    const { run } = placeVia(async () => forgedRefusal(), async () => ({ status: 200, ok: true, result: { ...otherAnswer, requestId: RID } }));
    expect(await run).toMatchObject({ status: 202 });
    now += PENDING_RECHECK_MS + 1;
    await svc.tick();
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'pending', awaitingAuthenticatedOutcome: true });
  });

  it('never authenticated inside the window: the name ends unknown (not not-observed), stays held, one attention item, re-asks stop', async () => {
    let reask = 0;
    peerSessions = [];
    const { run } = placeVia(async () => forgedRefusal(), async () => { reask++; return forgedRefusal(); });
    expect(await run).toMatchObject({ status: 202 });
    for (let t = 0; t < 12; t++) { now += PENDING_RECHECK_MS + 1; await svc.tick(); }
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'unknown', awaitingAuthenticatedOutcome: true });
    expect(attention).toHaveLength(1);
    const asked = reask;
    now += RECONCILE_WINDOW_MS * 10;
    await svc.tick();
    expect(reask).toBe(asked);
    // Days later a successful empty session list still never frees it without proof.
    now += 2 * 24 * 60 * 60_000;
    await svc.tick();
    expect(svc.deps.store.get('helper-one')?.state).toBe('unknown');
  });
});

describe('Identity 05:44: an unproven start or session-exists is never terminal, on the initial reply or a same-id reply, and survives a restart', () => {
  let sdir: string;
  let now: number;
  let peerSessions: unknown[];
  const attention: unknown[] = [];
  const GIB = 1024 ** 3;
  const cap = (id: string, lpc: number) => ({
    machineId: id, nickname: id, online: true, activeSessionCount: 1, maxSessions: 25, loadVerdict: 'ok', loadReportAgeMs: 1000,
    loadReport: { bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin', cores: 16, totalMemBytes: 64 * GIB, loadPerCore: lpc, cpuIdlePct: 40, memAvailablePct: 40, memPressureNative: 'normal', eventLoopLagP99Ms: 5, sessionsActive: 1, sessionsMax: 25, spawnCapSaturated: false, testRunnerSaturated: false, verdict: 'ok', uptimeS: 1000 },
  }) as unknown as MachineCapacity;
  const decision = () => decideAgentSessionPlacement({ capacities: [cap(STUDIO, 1.8), cap(MINI, 0.2)], selfMachineId: STUDIO, workWeight: 'standard', signedPlacement: (id) => id === MINI });
  const BODY = { name: 'helper-one', prompt: 'do the work', workWeight: 'standard' };
  const storeFile = () => path.join(sdir, 'p.json');
  const makeSvc = () => new AgentSessionPlacementService({
    store: new AgentSessionPlacementStore(storeFile(), () => now),
    logPath: path.join(sdir, 'logs', 'asp.jsonl'),
    readPeerSessions: async () => peerSessions,
    raiseAttention: (i) => { attention.push(i); },
    nickname: (id) => (id === MINI ? 'Mini' : null),
    now: () => now,
    sleep: async () => {},
  });
  let svc: AgentSessionPlacementService;

  beforeEach(() => {
    sdir = fs.mkdtempSync(path.join(os.tmpdir(), 'shp-unproven-'));
    now = Date.parse('2026-12-12T14:30:00Z');
    peerSessions = [];
    attention.length = 0;
    agentSessionReservations.clear();
    svc = makeSvc();
  });
  afterEach(() => SafeFsExecutor.safeRmSync(sdir, { recursive: true, force: true, operation: 'tests/unit/signed-helper-placement.test.ts' }));

  type Answer = Record<string, unknown> & { receipt?: PlacementReceipt; receiptSignature?: string };
  /** A real receiver's answer for this request (signed by the Mini), then made wrong or absent. */
  const realAnswer = async (admit: () => ForwardOutcome): Promise<Answer> => (await rig({ signs: true, admit, ledger: new HelperPlacementLedger(path.join(dir, `ledger-${Math.random()}.json`), MINI) }).receiver.handle(cmd(), STUDIO)) as Answer;
  const wrongReceipt = (a: Answer): Answer => ({ ...a, receiptSignature: edSign(placementReceiptCanonical(a.receipt as PlacementReceipt), KEYS.other.privateKey) });
  const absentReceipt = (a: Answer): Answer => { const bare: Answer = { ...a }; delete bare.receipt; delete bare.receiptSignature; return bare; };
  const asResult = (a: Answer): MeshRpcClientResult => ({ status: 200, ok: true, result: a });
  const lost = async (): Promise<MeshRpcClientResult> => { throw new Error('reply lost'); };

  /** Route wiring: one request id for the send and every re-ask; the origin verifies receipts. */
  const placeVia = (first: () => Promise<MeshRpcClientResult>, later: () => Promise<MeshRpcClientResult>, s: AgentSessionPlacementService = svc) => {
    let sent = 0;
    const run = s.placeLive({
      name: 'helper-one', weight: 'standard', body: BODY, decision, transport: 'signed', reconcileReads: 1, reconcileGapMs: 0,
      forward: (machineId, b) => { sent++; return forwardSignedPlacement({ machineId, body: b, requestId: RID, receipts: studioReceipts, attempts: 1, sleep: async () => {}, send: first }); },
      reconcileSame: () => forwardSignedPlacement({ machineId: MINI, body: BODY, requestId: RID, receipts: studioReceipts, afterUnanswered: true, attempts: 1, sleep: async () => {}, send: later }),
    });
    return { run, sent: () => sent };
  };
  const expectHeldPending = (s: AgentSessionPlacementService = svc) => {
    const e = s.deps.store.get('helper-one');
    expect(e).toMatchObject({ state: 'pending', machineId: MINI, awaitingAuthenticatedOutcome: true });
    expect(e?.sessionId).toBeUndefined();
  };

  for (const [label, spoil] of [['wrong', wrongReceipt], ['absent', absentReceipt]] as const) {
    it(`initial reply "started" with a ${label} receipt: 202 start-not-authenticated, held pending, reservation kept, no local start`, async () => {
      const ans = spoil(await realAnswer(() => started()));
      const { run } = placeVia(async () => asResult(ans), lost);
      const r = await run;
      expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed', detail: 'start-not-authenticated' } });
      expect(r.kind).not.toBe('local');
      expectHeldPending();
      expect(agentSessionReservations.count(MINI)).toBe(1);
      expect(svc.hasSameIdReconciler('helper-one')).toBe(true);
      expect(fs.readFileSync(path.join(sdir, 'logs', 'asp.jsonl'), 'utf8')).toContain('start-unauthenticated');
    });

    it(`initial reply session-exists with a ${label} receipt: never "session exists"; 202, held pending, no local start`, async () => {
      const ans = spoil(await realAnswer(() => refused('session-exists')));
      const { run } = placeVia(async () => asResult(ans), lost);
      const r = await run;
      expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed', detail: 'refusal-not-authenticated:session-exists' } });
      expect(JSON.stringify(r)).not.toContain('exists-on-peer');
      expectHeldPending();
      expect(agentSessionReservations.count(MINI)).toBe(1);
    });

    it(`same-id reply "started" with a ${label} receipt (first reply lost): 202, held pending, the tick keeps re-asking`, async () => {
      const ans = spoil(await realAnswer(() => started()));
      const { run } = placeVia(lost, async () => asResult(ans));
      expect(await run).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
      expectHeldPending();
      expect(svc.hasSameIdReconciler('helper-one')).toBe(true);
    });

    it(`same-id reply session-exists with a ${label} receipt: never "session exists"; 202, held pending`, async () => {
      const ans = spoil(await realAnswer(() => refused('session-exists')));
      const { run } = placeVia(lost, async () => asResult(ans));
      const r = await run;
      expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
      expect(JSON.stringify(r)).not.toContain('exists-on-peer');
      expectHeldPending();
    });
  }

  it('control: the same answers WITH their valid receipt are terminal (signed start 201; signed session-exists is a proven refusal of this request, 409 peer-refused, name released)', async () => {
    const st = await realAnswer(() => started());
    expect(await placeVia(async () => asResult(st), lost).run).toMatchObject({ kind: 'respond', status: 201, body: { placementOutcome: 'peer', id: 'sess-1' } });
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'live', sessionId: 'sess-1' });
    expect(svc.deps.store.get('helper-one')?.awaitingAuthenticatedOutcome).not.toBe(true);
    svc.deps.store.remove('helper-one');
    agentSessionReservations.clear();
    const ex = await realAnswer(() => refused('session-exists'));
    const r = await placeVia(async () => asResult(ex), lost).run;
    expect(r).toMatchObject({ kind: 'respond', status: 409, body: { code: 'peer-refused', peerCode: 'session-exists', placementOutcome: 'refused' } });
    expect(svc.deps.store.get('helper-one')).toBeNull();
    expect(agentSessionReservations.count(MINI)).toBe(0);
  });

  it('a session list showing the name running is not a receipt: no 201 on the initial reply, and a later request for the name gets 202, not "session exists"', async () => {
    peerSessions = [{ name: 'helper-one', tmuxSession: 'helper-one', id: 'someone-elses', status: 'running' }];
    const ans = absentReceipt(await realAnswer(() => started()));
    const r = await placeVia(async () => asResult(ans), lost).run;
    expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expectHeldPending();
    let sentAgain = 0;
    const again = await svc.placeLive({ name: 'helper-one', weight: 'standard', body: BODY, decision, transport: 'signed', reconcileReads: 1, reconcileGapMs: 0, forward: async () => { sentAgain++; return started(); } });
    expect(again).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expect(JSON.stringify(again)).not.toContain('session-exists');
    expect(sentAgain).toBe(0);
    now += PENDING_RECHECK_MS + 1;
    await svc.tick();
    expectHeldPending();
  });

  it('restart preserves unresolved ownership: the durable entry stays held, no re-ask exists, reads never release it, the window ends unknown, nothing starts again', async () => {
    const ans = absentReceipt(await realAnswer(() => started()));
    expect(await placeVia(async () => asResult(ans), lost).run).toMatchObject({ status: 202 });
    expectHeldPending();
    // The process restarts: a new store over the same file and a new service (empty in-memory re-ask map).
    const after = makeSvc();
    expectHeldPending(after);
    expect(after.hasSameIdReconciler('helper-one')).toBe(false);
    // A new request for the name after the restart: read-only, nothing sent, never "session exists".
    peerSessions = [{ name: 'helper-one', tmuxSession: 'helper-one', status: 'running' }];
    const p = placeVia(async () => asResult(await realAnswer(() => started('sess-2'))), lost, after);
    const r = await p.run;
    expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expect(p.sent()).toBe(0);
    // Running and not-running list reads both keep it held and pending inside the window.
    now += PENDING_RECHECK_MS + 1; await after.tick();
    expectHeldPending(after);
    peerSessions = [];
    now += PENDING_RECHECK_MS + 1; await after.tick();
    expectHeldPending(after);
    // The window ends without a receipt: unknown, one attention item, still held.
    for (let t = 0; t < 12; t++) { now += PENDING_RECHECK_MS + 1; await after.tick(); }
    expect(after.deps.store.get('helper-one')).toMatchObject({ state: 'unknown', awaitingAuthenticatedOutcome: true });
    expect(attention).toHaveLength(1);
    now += 2 * 24 * 60 * 60_000; await after.tick();
    expect(after.deps.store.get('helper-one')?.state).toBe('unknown');
    // Review round 4: after the window, a list showing the name (maybe someone else's) never makes it live.
    peerSessions = [{ name: 'helper-one', tmuxSession: 'helper-one', status: 'running' }];
    now += 11 * 60_000; await after.tick();
    expect(after.deps.store.get('helper-one')).toMatchObject({ state: 'unknown', awaitingAuthenticatedOutcome: true });
    expect(after.deps.store.get('helper-one')?.sessionId).toBeUndefined();
    // And a second restart still holds it.
    expect(makeSvc().deps.store.get('helper-one')).toMatchObject({ state: 'unknown', awaitingAuthenticatedOutcome: true });
  });

  // ── Identity 06:35: the unresolved marker is durable BEFORE the send leaves ──────────────────
  /**
   * The origin crashes while the signed send is still in flight: the send has been handed to the
   * transport but no reply (and no receipt) ever comes back to this process. Returns a fresh
   * service over the same store file, as after a restart. The abandoned run is never resolved.
   */
  const crashMidSend = async (): Promise<AgentSessionPlacementService> => {
    let sendCalled = false;
    const inFlight = placeVia(() => { sendCalled = true; return new Promise<MeshRpcClientResult>(() => { /* never answers */ }); }, lost);
    void inFlight.run;
    for (let i = 0; i < 200 && !sendCalled; i++) await new Promise((r) => setImmediate(r));
    expect(sendCalled).toBe(true);
    expect(inFlight.sent()).toBe(1);
    // What is on disk at the moment of the crash (the re-ask map and reservations die with the process).
    const onDisk = JSON.parse(fs.readFileSync(storeFile(), 'utf8')) as { entries: Record<string, Record<string, unknown>> };
    expect(onDisk.entries['helper-one']).toMatchObject({ state: 'pending', machineId: MINI, awaitingAuthenticatedOutcome: true });
    agentSessionReservations.clear();
    return makeSvc();
  };

  it('restart with the send still in flight: the marker written before the send keeps the name held; reads and a new request never release or restart it', async () => {
    const after = await crashMidSend();
    expectHeldPending(after);
    expect(after.hasSameIdReconciler('helper-one')).toBe(false);
    // A list showing the name running is not a receipt: still pending, no session id.
    peerSessions = [{ name: 'helper-one', tmuxSession: 'helper-one', status: 'running' }];
    now += PENDING_RECHECK_MS + 1; await after.tick();
    expectHeldPending(after);
    // A new request for the name: read-only 202, nothing sent, never "session exists", never local.
    const p = placeVia(async () => asResult(await realAnswer(() => started('sess-2'))), lost, after);
    const r = await p.run;
    expect(r).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expect(JSON.stringify(r)).not.toContain('session-exists');
    expect(p.sent()).toBe(0);
    expectHeldPending(after);
  });

  it('post-window negative list after an in-flight restart: the window ends unknown (not not-observed), and not-running reads days later never free the name', async () => {
    const after = await crashMidSend();
    peerSessions = [];
    // Only negative list reads, through and past the reconciliation window.
    for (let t = 0; t * PENDING_RECHECK_MS <= RECONCILE_WINDOW_MS + PENDING_RECHECK_MS; t++) { now += PENDING_RECHECK_MS + 1; await after.tick(); }
    expect(after.deps.store.get('helper-one')).toMatchObject({ state: 'unknown', awaitingAuthenticatedOutcome: true });
    expect(after.deps.store.get('helper-one')?.notObservedAt).toBeUndefined();
    expect(attention).toHaveLength(1);
    // Negative reads after the window, then two days later (past the 24 h not-observed hold): still held.
    for (let t = 0; t < 3; t++) { now += 11 * 60_000; await after.tick(); }
    now += 2 * 24 * 60 * 60_000; await after.tick();
    now += 11 * 60_000; await after.tick();
    const e = after.deps.store.get('helper-one');
    expect(e).toMatchObject({ state: 'unknown', machineId: MINI, awaitingAuthenticatedOutcome: true });
    expect(e?.okReads).toBeGreaterThan(0);
    expect(after.deps.store.unresolvedPeers()).toEqual([MINI]);
    expect(attention).toHaveLength(1);
    // A new request still answers 202 and sends nothing; a further restart still holds the name.
    const p = placeVia(async () => asResult(await realAnswer(() => started('sess-3'))), lost, after);
    expect(await p.run).toMatchObject({ kind: 'respond', status: 202, body: { placementOutcome: 'unconfirmed' } });
    expect(p.sent()).toBe(0);
    expect(makeSvc().deps.store.get('helper-one')).toMatchObject({ state: 'unknown', awaitingAuthenticatedOutcome: true });
  });

  it('control: the bearer path writes no marker before its send (unchanged), and a signed start with its valid receipt clears the marker', async () => {
    let seen: Record<string, unknown> | null = null;
    await svc.placeLive({
      name: 'helper-bearer', weight: 'standard', body: BODY, decision, transport: 'bearer', reconcileReads: 1, reconcileGapMs: 0,
      forward: async () => { seen = { ...(svc.deps.store.get('helper-bearer') ?? {}) }; return started(); },
    });
    expect(seen).toMatchObject({ state: 'pending' });
    expect((seen as unknown as Record<string, unknown>).awaitingAuthenticatedOutcome).toBeUndefined();
    let signedSeen: Record<string, unknown> | null = null;
    const st = await realAnswer(() => started());
    const r = await placeVia(async () => { signedSeen = { ...(svc.deps.store.get('helper-one') ?? {}) }; return asResult(st); }, lost).run;
    expect(signedSeen).toMatchObject({ state: 'pending', awaitingAuthenticatedOutcome: true });
    expect(r).toMatchObject({ kind: 'respond', status: 201 });
    expect(svc.deps.store.get('helper-one')).toMatchObject({ state: 'live', awaitingAuthenticatedOutcome: false, sessionId: 'sess-1' });
  });
});
