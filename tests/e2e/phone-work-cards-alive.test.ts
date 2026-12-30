// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" test for work cards from the owner's phone (docs/specs/phone-work-cards.md).
 *
 * Boots the REAL AgentServer on the production init path with a REAL WorkBoardRuntime over a real
 * CoherenceJournal, pairs an owner phone in the server's own MobilePairingService, and drives both routes
 * with real device and presence signatures: the phone opens one card (200, the board's card), makes a card
 * from a Telegram message with Face ID over `work-card-create` (201, `source` stored), and reads it back.
 * The bearer reaches the create's write gate and is refused for having no device signature (the route is
 * mounted and wired: an unwired dependency answers 503 work-board-disabled).
 */
import { markApproverForTest } from '../../src/server/mobileApprover.js';
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { WORK_CARD_KIND_REGISTRATION, WORK_CARD_RECORD_KIND, WORK_BOARD_STORE_KEY, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { WorkBoardRuntime } from '../../src/core/WorkBoardRuntime.js';
import type { MobilePairingService } from '../../src/server/mobilePairingRoutes.js';
import { permissionPresenceMessage } from '../../src/server/mobilePermissionsRoutes.js';
import { phoneCardDraftHash, parsePhoneCardDraft } from '../../src/server/phoneWorkCards.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { signerKeyHashOf } from '../../src/core/AppRecordSignatures.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import { ConflictStore } from '../../src/core/ConflictStore.js';
import { DroppedOriginRegistry } from '../../src/core/RollbackUnmerge.js';
import { LEVEL1_ENDORSEMENT_KIND_REGISTRATION, LEVEL1_ENDORSEMENT_STORE_KEY, endorsementMessage } from '../../src/core/Level1EndorsementReplicatedStore.js';
import { createEndorsementPort } from '../../src/server/level1EndorsementReader.js';
import { MachinePoolRegistry } from '../../src/core/MachinePoolRegistry.js';
import { MachineEvidenceStore } from '../../src/core/MachineEvidenceStore.js';
import { deviceTapMessage } from '../../src/server/everydayPhoneTap.js';
import { tapActionLine } from '../../src/core/WorkCardStore.js';

const AUTH = 'test-e2e-phone-work-cards';
const PIN = '482913';
const HOST = 'echo.example.dev';
const tmpDirs: string[] = [];

function mkConfig(): { config: InstarConfig; stateDir: string } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-work-cards-e2e-')); tmpDirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  const config = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, dashboardPin: PIN, requestTimeoutMs: 10000, version: '0.0.0',
    workBoard: { enabled: true },
    mobilePairing: { enabled: true, permissionActions: { enabled: true }, multiRoute: { enabled: false } },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}
const sm = () => ({ listRunningSessions: () => [], getSession: () => null }) as never;
const auth = () => ({ Authorization: `Bearer ${AUTH}` });

afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/phone-work-cards-alive.test.ts' }); });

interface Rig { runtime: WorkBoardRuntime; journal: CoherenceJournal; lines: Array<{ key: string; id: string; text: string }>; briefs: string[]; conversations: Set<string>; removed: string[] }

function mkRuntime(stateDir: string, opts: { rotateBytes?: number } = {}): Rig {
  const reg = new ReplicatedKindRegistry(); reg.register(WORK_CARD_KIND_REGISTRATION);
  const journal = new CoherenceJournal({
    stateDir, machineId: 'm1', flushIntervalMs: 1_000_000,
    ...(opts.rotateBytes ? { retention: { [WORK_CARD_RECORD_KIND]: { maxFileBytes: opts.rotateBytes, rotateKeep: 0 } } } : {}),
  } as never);
  journal.open(); journal.setReplicatedKindRegistry(reg);
  let t = Date.parse('2026-11-12T20:00:00Z');
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1000) }), registry: reg, origin: 'm1', stores: () => ({ [WORK_BOARD_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
  const streams = new ReplicatedPeerStreamReader({ stateDir, registry: reg, selfMachineId: 'm1', autoRebuild: false });
  const lines: Rig['lines'] = []; const briefs: string[] = []; const conversations = new Set<string>(); const removed: string[] = [];
  const runtime = new WorkBoardRuntime({
    machineId: 'm1', enabled: () => true, rawSettings: () => ({}), saveSettings: () => true,
    emit: (k, b) => { const r = emitter.emit(WORK_BOARD_STORE_KEY, k, b); journal.flush(); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}), ...(r.hlc ? { hlc: r.hlc } : {}) }; },
    awaitDurable: async () => { journal.flush(); },
    loadUnion: () => {
      journal.flush();
      const out: UnionEntry[] = [];
      for (const byOrigin of streams.loadAllOriginRecords(WORK_BOARD_STORE_KEY).values()) for (const r of byOrigin) out.push({ data: { ...r.data, recordKey: r.envelope.recordKey, hlc: r.envelope.hlc, op: r.envelope.op, origin: r.origin }, origin: r.origin });
      return out;
    },
    journalBytes: () => 0,
    conversation: {
      create: (_id, key) => { conversations.add(key); }, exists: (key) => conversations.has(key),
      appendSystemLine: (key, id, text) => { if (!lines.some((l) => l.id === id)) lines.push({ key, id, text }); },
      remove: (key) => { conversations.delete(key); removed.push(key); },
      serves: () => true, aliasFor: () => 7, hasLiveSession: () => false,
      dispatchSystem: async (input) => { briefs.push(input.text); return { outcome: 'spawned' }; },
      injectLive: () => false, attachment: () => null, lastPersonMessageAt: () => null,
    },
    relayReady: () => true, capacityProbe: () => ({ ok: true }),
    ownerPersonKey: () => 'owner', displayName: () => 'Justin', timezone: () => 'America/Los_Angeles',
    detectCredential: (text) => (/sk-ant-[A-Za-z0-9]{10,}/.test(text) ? 'anthropic-api-key' : null),
    ledgerNote: () => {}, degradation: () => {}, leaseHolder: () => 'm1',
  });
  return { runtime, journal, lines, briefs, conversations, removed };
}


type Phone = { dev: ReturnType<typeof makeDevice>; presence: ReturnType<typeof makeDevice>; id: string };
let tick = 0;
function send(app: Parameters<typeof request>[0], phone: Phone, method: 'POST' | 'GET', p: string, body?: unknown) {
  const time = String(Date.now() + (tick++ % 1000));
  const raw = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body));
  const sig = phone.dev.sign(canonicalString(phone.id, HOST, method, p, time, raw));
  const r = method === 'POST' ? request(app).post(p).set('Content-Type', 'application/json') : request(app).get(p);
  r.set('X-Instar-Device', phone.id).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  return method === 'POST' ? r.send(raw.toString()) : r;
}

describe('Work cards from the owner phone E2E (feature is alive)', () => {
  it('the owner phone opens one card and makes a card from a message through the real server', async () => {
    const { config, stateDir } = mkConfig();
    const rig = mkRuntime(stateDir);
    rig.runtime.start();
    const late = { ledgerNote: null, ownerPersonKey: null, displayName: null };
    const telegram = { getAllTopicMappings: () => [{ topicId: 4242 }], getTopicHistory: () => [] };
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => rig.runtime, workBoardLate: late, telegram: telegram as never });
    await server.start();
    const app = server.getApp();
    try {
      const pairing = (server as unknown as { mobilePairing: MobilePairingService }).mobilePairing;
      const dev = makeDevice(); const presence = makeDevice();
      const created = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
      if (!created.ok) throw new Error('pair');
      pairing.devices.applyConfirm(created.device.id, { ok: true });
      expect(markApproverForTest(pairing, created.device.id, presence.publicKey)).toBe('set');
      const owner: Phone = { dev, presence, id: created.device.id };

      // The bearer reaches the create's write gate (wired), and is refused for having no device signature.
      const b = await request(app).post('/mobile/work-board/cards').set(auth()).send({ requestId: 'aaaaaaaa-1111', pin: PIN });
      expect(b.status, JSON.stringify(b.body)).toBe(403); expect(b.body.error).toBe('device-signature-required');

      // An agent card: the phone opens it alone and gets the board's card.
      const agentCard = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Pick a venue', need: 'Choose one', doneWhen: [{ id: 'd1', text: 'Booked' }], outward: false, recommendation: 'Venue A: closest to everyone.', whyYou: 'Only you know who is coming.' });
      expect(agentCard.status).toBe(201);
      const one = await send(app, owner, 'GET', `/mobile/work-board/cards/${agentCard.body.cardId}`);
      expect(one.status, JSON.stringify(one.body)).toBe(200);
      expect(one.body.card.id).toBe(agentCard.body.cardId);

      // "Approve on your phone" for a card that spends: offered only once this phone can be notified, and wired to the real notice.
      const paid = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Pay the deposit', need: 'Action: Pay the deposit\nAmount: USD 10.00\nTo: The example venue', doneWhen: [{ id: 'd1', text: 'Paid' }], outward: true, recommendation: 'Pay it: the date is held.', whyYou: 'It spends money.' });
      const shown = (await send(app, owner, 'GET', `/mobile/work-board/cards/${paid.body.cardId}`)).body.card;
      const approve = { action: 'approve', materialHash: shown.materialHash, titleHash: shown.titleHash };
      const refused = () => request(app).post(`/work-board/cards/${shown.id}/tap`).set(auth()).send(approve);
      expect((await refused()).body).toMatchObject({ error: 'person-required', proof: 'pin' }); expect((await refused()).body.phone).toBeUndefined();
      pairing.devices.setPush(owner.id, { token: 'a'.repeat(64), environment: 'sandbox', notifyTokenHash: 'b'.repeat(64), revision: 1 });
      expect((await refused()).body).toMatchObject({ proof: 'pin', phone: true });
      const { nativeCardRequest } = await import(path.resolve(__dirname, '../../dashboard/console/work-model.js'));
      const pageCard = (await request(app).get('/work-board/cards/' + shown.id).set(auth())).body.card;
      expect(nativeCardRequest(pageCard, shown, 'approve', approve)).toEqual({ cardId: shown.id, action: 'approve', materialHash: shown.materialHash });
      const notices: string[] = [];
      const askCard = pairing.push!.askCard.bind(pairing.push);
      pairing.push!.askCard = async (id) => { notices.push(id); return askCard(id); };
      // This server holds no key for Apple's service, so the page is told that the phone was not reached; nothing is decided.
      const ask = await request(app).post(`/work-board/cards/${shown.id}/ask-phone`).set(auth()).send(approve);
      expect(ask.status, JSON.stringify(ask.body)).toBe(503); expect(ask.body.error).toBe('phone-not-reached'); expect(notices).toEqual([shown.id]);
      expect(rig.runtime.svc.view(shown.id)!.card.taps).toEqual([]);

      // Make a card from a Telegram message with Face ID.
      const body = { requestId: '6f1c2a40-0b1e-4c8e-9a51-3d2b7e9f0c11', title: 'Book the venue', need: 'Adriana asked us to book the venue.', doneWhen: [{ id: 'd1', text: 'Booked' }], source: { conversationKey: 'telegram:4242', messageId: '991' } };
      const parsed = parsePhoneCardDraft(body); if (!parsed.ok) throw new Error(parsed.error);
      const h = phoneCardDraftHash(parsed.draft);
      const pre = await send(app, owner, 'POST', '/mobile/work-board/cards', { ...body, preflight: true });
      expect(pre.status, JSON.stringify(pre.body)).toBe(200); expect(pre.body.draftHash).toBe(h);
      const ch = await send(app, owner, 'POST', '/mobile/permissions/challenge', { action: 'work-card-create', target: body.requestId, proposalHash: h });
      expect(ch.status, JSON.stringify(ch.body)).toBe(200);
      const presenceSig = presence.sign(permissionPresenceMessage(owner.id, HOST, ch.body.challenge, `work-card-create ${body.requestId} ${h}`));
      const made = await send(app, owner, 'POST', '/mobile/work-board/cards', { ...body, challenge: ch.body.challenge, presenceSig });
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      expect(made.body.card.source).toEqual(body.source);
      expect(rig.conversations.has(made.body.conversationKey)).toBe(true);
      const back = await send(app, owner, 'GET', `/mobile/work-board/cards/${made.body.cardId}`);
      expect(back.status).toBe(200); expect(back.body.card.title).toBe('Book the venue');
    } finally { await server.stop(); rig.runtime.stop?.(); }
  });

  it('after one Face ID tap the phone settles an everyday card with one touch, unless another machine could not read it', async () => {
    const { config, stateDir } = mkConfig();
    const rig = mkRuntime(stateDir);
    rig.runtime.start();
    // The real machine list over the real file; `restart` is what a new start of the server finds.
    const restart = () => new MachinePoolRegistry({
      listMachines: () => [{ machineId: 'm1' }, { machineId: 'm2', hardware: { instarVersion: '9.9.9' } as never }], selfMachineId: () => 'm1', pairingOf: () => 'pairing-1',
      clockSkewToleranceMs: 300_000, failoverThresholdMs: 900_000, evidenceStore: new MachineEvidenceStore(stateDir),
    });
    let pool = restart();
    const report = (version: string | null) => pool.recordHeartbeat({ machineId: 'm2', selfReportedLastSeen: new Date().toISOString(), ...(version ? { coherenceAdvert: { instarVersion: version } as never } : {}) });
    const machinePoolRegistry = { getCapacities: () => pool.getCapacities(), getCapacity: (id: string) => pool.getCapacity(id), lastReportedVersion: (id: string) => pool.lastReportedVersion(id) };
    const server = new AgentServer({
      config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null },
      meshSelfId: 'm1', machinePoolRegistry: machinePoolRegistry as never,
    });
    await server.start();
    const app = server.getApp();
    const reg = new ReplicatedKindRegistry(); reg.register(LEVEL1_ENDORSEMENT_KIND_REGISTRATION);
    const dir = path.join(stateDir, 'endorsements'); fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    const journal = new CoherenceJournal({ stateDir: dir, machineId: 'm1', flushIntervalMs: 1_000_000 }); journal.open(); journal.setReplicatedKindRegistry(reg);
    try {
      const pairing = (server as unknown as { mobilePairing: MobilePairingService }).mobilePairing;
      const dev = makeDevice(); const presence = makeDevice();
      const created = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
      if (!created.ok) throw new Error('pair');
      pairing.devices.applyConfirm(created.device.id, { ok: true });
      markApproverForTest(pairing, created.device.id, presence.publicKey);
      const owner: Phone = { dev, presence, id: created.device.id };
      // What server.ts wires at boot: the ledger that names the phone's key, and the replicated evidence.
      const kp = generateSigningKeyPair(); const signerKeyHash = signerKeyHashOf(kp.publicKey);
      pairing.keyLedger = new MobileDeviceKeyLedger({
        stateDir: dir, keyLookup: () => ({ status: 'ok', publicKeyPem: kp.publicKey }),
        signer: { machineId: () => 'm1', signerKeyHash: () => signerKeyHash, sign: (p) => ({ machineId: 'm1', signerKeyHash, sig: edSign(p, kp.privateKey) }) },
      });
      pairing.keyLedger.recordActivation(pairing.devices.get(owner.id)!, 'telegram-dm', '2026-12-01T10:00:00.000Z');
      const stores = () => ({ [LEVEL1_ENDORSEMENT_STORE_KEY]: { enabled: true } });
      const streams = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg, selfMachineId: 'm1', autoRebuild: true });
      const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => Date.now() }), registry: reg, origin: 'm1', stores, loadWitness: (a, b) => streams.loadWitness(a, b) });
      pairing.endorsements = createEndorsementPort({
        registry: reg, stores, streams, droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }), conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
        agentId: () => 'a'.repeat(64), ledgerRows: () => pairing.keyLedger!.rows(),
        emitter: { emit: (...a: Parameters<typeof emitter.emit>) => { const r = emitter.emit(...a); journal.flush(); return r; } },
      });

      const newCard = async (over: Record<string, unknown> = {}) => {
        const r = await request(app).post('/work-board/cards').set(auth()).send({ title: `Card ${tick++}`, need: 'Choose one', doneWhen: [{ id: 'd1', text: 'Done' }], outward: false, recommendation: 'The first: closest to everybody', whyYou: 'Only you know who is coming.', ...over });
        expect(r.status, JSON.stringify(r.body)).toBe(201);
        return (await send(app, owner, 'GET', `/mobile/work-board/cards/${r.body.cardId}`)).body.card as { id: string; materialHash: string; titleHash: string };
      };
      const bind = (c: { materialHash: string; titleHash: string }) => ({ materialHash: c.materialHash, titleHash: c.titleHash });
      const offer = async (c: { id: string; materialHash: string; titleHash: string }, tapAction = 'approve') => {
        const r = await send(app, owner, 'POST', '/mobile/permissions/challenge', { action: 'work-card-tap', target: c.id, tapAction, ...bind(c) });
        expect(r.status, JSON.stringify(r.body)).toBe(200);
        return { ...r.body, line: tapActionLine({ cardId: c.id, action: tapAction, ...bind(c) }) } as { challenge: string; proof: string; endorse?: { agentId: string; activationRowId: string; keyFingerprint: string }; line: string };
      };
      const faceId = (o: { challenge: string; line: string }) => ({ challenge: o.challenge, presenceSig: presence.sign(permissionPresenceMessage(owner.id, HOST, o.challenge, o.line)) });
      const oneTouch = (o: { challenge: string; line: string }) => ({ challenge: o.challenge, deviceSig: dev.sign(deviceTapMessage(owner.id, HOST, o.challenge, o.line)) });
      const tap = (c: { id: string; materialHash: string; titleHash: string }, proof: Record<string, unknown>) => send(app, owner, 'POST', `/mobile/work-board/cards/${c.id}/tap`, { action: 'approve', ...bind(c), ...proof });
      const approvedBy = (id: string) => rig.runtime.svc.view(id)!.card.approvedBy?.by ?? null;

      // The machine list knows a version for the other machine, but it has never reported here: Face ID, and nothing to confirm yet.
      const first = await newCard();
      const unheard = await offer(first);
      expect(unheard.proof).toBe('presence'); expect(unheard.endorse).toBeUndefined();
      report('1.3.2216');

      // Before the owner confirmed this phone's key: one touch is not offered, and refused when it is tried.
      const asked = await offer(first);
      expect(asked.proof).toBe('presence'); expect(asked.endorse).toBeDefined();
      const early = await tap(first, oneTouch(asked));
      expect(early.status).toBe(409); expect(early.body.error).toBe('presence-required'); expect(approvedBy(first.id)).toBeNull();

      // One Face ID tap that brings the confirmation along.
      const again = await offer(first);
      const endorsedAt = new Date().toISOString();
      const endorsementSignature = presence.sign(endorsementMessage({ ...again.endorse!, deviceId: owner.id, endorsedAt }));
      const yes = await tap(first, { ...faceId(again), endorsement: { endorsedAt, endorsementSignature } });
      expect(yes.status, JSON.stringify(yes.body)).toBe(200); expect(approvedBy(first.id)).toMatchObject({ proof: 'presence' });

      // From now on one touch does, and the card says how it was proven.
      const second = await newCard();
      const offered = await offer(second);
      expect(offered.proof).toBe('device'); expect(offered.endorse).toBeUndefined();
      pool = restart(); // the other machine sleeps on
      const touched = await tap(second, oneTouch(offered));
      expect(touched.status, JSON.stringify(touched.body)).toBe(200); expect(approvedBy(second.id)).toMatchObject({ kind: 'person', proof: 'device', isOwner: true });

      // An app that does not know the new answer signs with Face ID, and that goes on working.
      const third = await newCard();
      const known = await offer(third);
      expect(known.proof).toBe('device');
      expect((await tap(third, faceId(known))).status).toBe(200); expect(approvedBy(third.id)).toMatchObject({ proof: 'presence' });

      // Another machine that is too old, or says nothing: no offer, and no record even after an offer.
      const fourth = await newCard();
      for (const version of ['1.3.2215', null]) {
        report(version);
        pool = restart();
        expect((await offer(fourth)).proof, `${version}, after a restart`).toBe('presence');
      }
      report('1.3.2216');
      const before = await offer(fourth);
      expect(before.proof).toBe('device');
      report('1.3.2215');
      const late = await tap(fourth, oneTouch(before));
      expect(late.status).toBe(409); expect(late.body.error).toBe('presence-required'); expect(approvedBy(fourth.id)).toBeNull();
      report('1.3.2216');

      // What leaves the team keeps Face ID.
      expect((await offer(await newCard({ outward: true }))).proof).toBe('presence');

      // Stopping, closing and signing off: one touch counts for exactly the card the phone showed.
      const { svc } = rig.runtime; const agent = { kind: 'agent' } as const;
      type Shown = { id: string; materialHash?: string; titleHash: string };
      const settle = async (c: Shown, action: string, claimId?: string, sign: typeof oneTouch | typeof faceId = oneTouch) => {
        // One phone may ask for twelve challenges a minute; this case needs more, and the limit is not what it checks.
        (pairing as unknown as { deviceBucket: Map<string, number[]> }).deviceBucket.clear();
        const fields = { ...(c.materialHash ? { materialHash: c.materialHash } : {}), titleHash: c.titleHash, ...(claimId ? { claimId } : {}) };
        const o = (await send(app, owner, 'POST', '/mobile/permissions/challenge', { action: 'work-card-tap', target: c.id, tapAction: action, ...fields })).body as { challenge: string; proof: string };
        const done = await send(app, owner, 'POST', `/mobile/work-board/cards/${c.id}/tap`, { action, ...fields, ...sign({ challenge: o.challenge, line: tapActionLine({ cardId: c.id, action, ...fields }) }) });
        return { proof: o.proof, status: done.status, error: done.body.error as string | undefined };
      };
      const claimed = async () => {
        const c = await newCard();
        expect((await tap(c, oneTouch(await offer(c)))).status).toBe(200);
        expect(svc.addEvidence(agent, c.id, { itemId: 'd1', text: 'The table is booked' }).ok).toBe(true);
        const claim = svc.claimDone(agent, c.id);
        if (!claim.ok) throw new Error(JSON.stringify(claim));
        return { card: c, claimId: claim.claimId };
      };
      const taps = ['hold', 'withdraw-approval', 'reopen', 'archive', 'confirm-done'];
      const a = await claimed();
      for (const action of ['confirm-done', 'reopen', 'hold', 'withdraw-approval', 'archive']) {
        const claimId = action === 'confirm-done' || action === 'reopen' ? a.claimId : undefined;
        expect(await settle(a.card, action, claimId), action).toEqual({ proof: 'device', status: 200, error: undefined });
        expect(svc.recordsOf(a.card.id).filter((r) => r.d.action === action).map((r) => (r.d.by as { proof?: string }).proof), action).toEqual(['device']);
      }
      // Without the hash, or with that of a card that has changed since, nothing is written.
      const b = await claimed();
      const outward = await newCard({ outward: true });
      const [before5, outwardBefore] = [b.card.id, outward.id].map((id) => svc.recordsOf(id).length);
      for (const action of taps) {
        expect(await settle({ id: b.card.id, titleHash: b.card.titleHash }, action, b.claimId), `${action} without the hash`).toEqual({ proof: 'presence', status: 409, error: 'presence-required' });
        expect(await settle(outward, action, b.claimId), `${action} on a card that goes outside`).toEqual({ proof: 'presence', status: 409, error: 'presence-required' });
      }
      expect(svc.recordsOf(b.card.id)).toHaveLength(before5);
      expect(svc.recordsOf(outward.id)).toHaveLength(outwardBefore);
      expect(svc.edit(agent, b.card.id, { need: 'Choose another one' }).ok).toBe(true);
      for (const [how, sign] of [['one touch', oneTouch], ['Face ID', faceId]] as const) {
        for (const action of taps) expect(await settle(b.card, action, b.claimId, sign), `${action} on a changed card, ${how}`).toEqual({ proof: 'device', status: 409, error: 'stale-card' });
      }
      expect(svc.recordsOf(b.card.id)).toHaveLength(before5 + 1); // the edit only
      // An app that never names the card goes on as before with Face ID; confirming done needed the hash already.
      const unnamed = { id: b.card.id, titleHash: b.card.titleHash };
      expect(await settle(unnamed, 'confirm-done', b.claimId, faceId)).toEqual({ proof: 'presence', status: 409, error: 'stale-card' });
      for (const action of ['hold', 'withdraw-approval', 'reopen', 'archive']) {
        expect(await settle(unnamed, action, b.claimId, faceId), `${action} from an app that names no card`).toEqual({ proof: 'presence', status: 200, error: undefined });
      }
    } finally { journal.close(); await server.stop(); rig.runtime.stop?.(); }
  });
});
