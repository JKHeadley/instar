/**
 * CMT-2752: a conversation whose audience the team model cannot prove is `unknown`, and nothing treats
 * that as owner-only. Covers the resolver's decision table, create, read, move and system pages.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { DocumentStore } from '../../src/documents/store.js';
import { DocumentService, DocError, type Caller } from '../../src/documents/service.js';
import { mayDoDocument, type TeamView } from '../../src/documents/access.js';
import { audienceOf, resolveAudience, teamView, type Audience, type AudienceFacts, type TeamDeps } from '../../src/documents/teamAdapter.js';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/documents-audience-unknown.test.ts' }); });

const OWN = 'app:44444444-4444-4444-8444-444444444444';
const OWN2 = 'app:55555555-5555-4555-8555-555555555555';
const SHARED = 'telegram:500';
const DARK = 'telegram:600';

const ok: AudienceFacts = { teamOn: true, logOpen: true, health: 'ok', gaps: 0, pullerRefusing: false, ownedByPerson: false, confined: false, appOwned: false };

describe('resolveAudience', () => {
  it('team confirmed off with no log is owner-only when its confined list reads empty, unknown when unreadable', () => {
    expect(resolveAudience({ ...ok, teamOn: false, logOpen: false, health: 'absent', confined: false })).toBe('owner-only');
    expect(resolveAudience({ ...ok, teamOn: false, logOpen: false, health: 'absent', confined: null })).toBe('unknown');
    expect(resolveAudience({ ...ok, teamOn: false, logOpen: false, health: 'absent', confined: true })).toBe('shared');
  });
  it("a fresh agent's open, never-used log ('absent') with the team off is owner-only; with the team on it is unknown", () => {
    expect(resolveAudience({ ...ok, teamOn: false, health: 'absent' })).toBe('owner-only');
    expect(resolveAudience({ ...ok, teamOn: false, health: 'absent', confined: null })).toBe('unknown');
    expect(resolveAudience({ ...ok, teamOn: false, health: 'absent', confined: true })).toBe('shared');
    expect(resolveAudience({ ...ok, teamOn: true, health: 'absent' })).toBe('unknown');
  });
  it('team off keeps positive sharing history: a once-shared conversation never reads as owner-only', () => {
    // confined.json and the owned map survive team-off, so their evidence still counts.
    for (const over of [{ ownedByPerson: true }, { confined: true }, { appOwned: true }]) {
      expect(resolveAudience({ ...ok, teamOn: false, ...over }), JSON.stringify(over)).toBe('shared');
    }
  });
  it('team off with an open log: owner-only only from a complete, healthy history; any gap is unknown', () => {
    const off = { ...ok, teamOn: false as const };
    expect(resolveAudience(off)).toBe('owner-only');
    const cases: Partial<AudienceFacts>[] = [{ gaps: 1 }, { health: 'unreadable' }, { confined: null }, { pullerRefusing: true }];
    for (const over of cases) expect(resolveAudience({ ...off, ...over }), JSON.stringify(over)).toBe('unknown');
    // A gapped log still proves positive sharing it does show.
    expect(resolveAudience({ ...off, gaps: 3, confined: true })).toBe('shared');
  });
  it('a healthy, gap-free, readable log naming no one is owner-only', () => {
    expect(resolveAudience(ok)).toBe('owner-only');
  });
  it('positive evidence of sharing is shared', () => {
    for (const over of [{ ownedByPerson: true }, { confined: true }, { appOwned: true }]) {
      expect(resolveAudience({ ...ok, ...over })).toBe('shared');
    }
  });
  it('sharing evidence still wins over an unhealthy log', () => {
    expect(resolveAudience({ ...ok, gaps: 2, confined: true })).toBe('shared');
  });
  it('every gap in the proof is unknown, never owner-only', () => {
    const cases: Partial<AudienceFacts>[] = [
      { teamOn: 'error' }, { logOpen: false }, { health: 'unreadable' }, { health: 'absent' },
      { gaps: 1 }, { pullerRefusing: true }, { confined: null },
    ];
    for (const over of cases) expect(resolveAudience({ ...ok, ...over }), JSON.stringify(over)).toBe('unknown');
  });
});

describe('teamView audience', () => {
  const base: TeamDeps = {
    rows: () => [], verify: () => 'verified', personMay: () => false, isConfined: () => false, teamOn: () => true,
    teamRefusal: () => null, ownsConversation: () => false, ownerOnly: () => true,
  };
  it('ownerOnly is true only when the audience is proven owner-only', () => {
    const answers: Record<string, Audience> = { [OWN]: 'owner-only', [SHARED]: 'shared', [DARK]: 'unknown' };
    const v = teamView({ ...base, audience: (ref) => answers[ref] });
    expect([v.ownerOnly(OWN), v.ownerOnly(SHARED), v.ownerOnly(DARK)]).toEqual([true, false, false]);
    expect(v.audience?.(DARK)).toBe('unknown');
  });
  it('without an audience answer it keeps the boolean (older wiring)', () => {
    const v = teamView({ ...base, ownerOnly: (ref) => ref === OWN });
    expect([audienceOf(v, OWN), audienceOf(v, SHARED)]).toEqual(['owner-only', 'shared']);
  });
});

function setup(audience: (ref: string) => Audience) {
  const kp = generateSigningKeyPair();
  const signer: MachineSigner = { machineId: () => 'A', signerKeyHash: () => signerKeyHashOf(kp.publicKey), sign: (p) => ({ machineId: 'A', signerKeyHash: signerKeyHashOf(kp.publicKey), sig: edSign(p, kp.privateKey) }) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docaud-')); tmp.push(dir);
  const store = new DocumentStore(dir, { signer, keyLookup: () => ({ status: 'ok', publicKeyPem: kp.publicKey }), standing: () => 'ok' });
  const state = { audience };
  const team: TeamView = {
    personMay: () => false, ownerOnly: (ref) => state.audience(ref) === 'owner-only', audience: (ref) => state.audience(ref),
    sessionInPlace: (k, ref) => k === `place:${ref}`, teamRefusal: () => null, sendReachesOwner: () => false,
  };
  return { store, svc: new DocumentService(store, team), state, team };
}
const so = { keyHash: 'k', deviceId: 'd', domain: 'instar-device-v1' as const, payloadB64: 'e30', host: 'h', timeMs: '1', sig: 's' };
const bearer: Caller = { principal: { kind: 'bearer' }, actor: { type: 'agent', placeKey: 'owner-reach' }, access: {}, reader: { kind: 'owner' } };
const ownerReachAgent: Caller = { principal: { kind: 'agent', placeKey: 'telegram:topic:1', ownerReach: true }, actor: { type: 'agent', placeKey: 'telegram:topic:1' }, access: {}, reader: { kind: 'owner' } };
const ownerPhone: Caller = { principal: { kind: 'owner-device', client: 'phone', approvedVia: 'phone' }, actor: { type: 'owner-phone', deviceId: 'od', signedOrigin: so }, access: {}, reader: { kind: 'owner' } };
const MD = '# Plan\n\nThree steps.\n';
const depsOf = (store: DocumentStore, id: string): Record<string, number> => {
  const held: Record<string, number> = {};
  for (const r of store.rowsOf(id)) { const k = `${r.origin}/${r.incarnation}`; held[k] = Math.max(held[k] ?? 0, r.seq); }
  return held;
};
const code = (fn: () => unknown): string | null => { try { fn(); return null; } catch (e) { return e instanceof DocError ? e.code : String(e); } };

describe('documents with an unknown audience (CMT-2752)', () => {
  it('the real AgentServer wiring records unknown waits and leaves no-peer answers quiet', () => {
    const server = Object.create(AgentServer.prototype) as any;
    let refusing = true;
    const noteAudienceUnknown = vi.fn();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audience-server-')); tmp.push(dir);
    server.config = { stateDir: dir };
    server.mobilePairing = {
      teamOn: () => true,
      teamPuller: { refusing: () => refusing, noteAudienceUnknown },
      teamLog: () => ({ healthState: () => 'ok', gaps: () => [], ownerOf: () => null, isConfined: () => false }),
      appConversationOwner: () => null,
    };
    const deps = server.documentTeamDeps();
    expect(deps.audience!('telegram:1')).toBe('unknown');
    expect(noteAudienceUnknown).toHaveBeenCalledTimes(1);
    noteAudienceUnknown.mockImplementationOnce(() => { throw new Error('log unavailable'); });
    expect(deps.audience!('telegram:1')).toBe('unknown');
    noteAudienceUnknown.mockClear();
    refusing = false;
    expect(deps.audience!('telegram:1')).toBe('owner-only');
    expect(noteAudienceUnknown).not.toHaveBeenCalled();
    server.mobilePairing.appConversationOwner = () => ({ userId: 'owner' });
    expect(deps.audience!('telegram:1')).toBe('shared');
    expect(noteAudienceUnknown).not.toHaveBeenCalled();
  });

  it('create: owner-reach callers are refused into an unknown conversation and nothing is left behind', () => {
    const { svc, store } = setup((ref) => (ref === DARK ? 'unknown' : ref === OWN ? 'owner-only' : 'shared'));
    for (const c of [bearer, ownerReachAgent]) {
      expect(code(() => svc.create(c, { title: 't', markdown: MD, primary: DARK }))).toBe('audience-unknown');
    }
    expect([...store.docIds()]).toHaveLength(0);
    // The normal outcomes stay: owner-only creates, shared refuses as before.
    expect(code(() => svc.create(bearer, { title: 't', markdown: MD, primary: OWN }))).toBeNull();
    expect(code(() => svc.create(bearer, { title: 't', markdown: MD, primary: SHARED }))).toBe('primary-wider-than-caller');
  });

  it('create: no caller creates into an unknown conversation, scoped sessions and the owner phone included', () => {
    const { svc, store } = setup((ref) => (ref === DARK ? 'unknown' : ref === OWN ? 'owner-only' : 'shared'));
    const scoped = (ref: string): Caller => ({ principal: { kind: 'agent', placeKey: `place:${ref}`, ownerReach: false }, actor: { type: 'agent', placeKey: `place:${ref}` }, access: {}, reader: { kind: 'owner' } });
    expect(code(() => svc.create(scoped(DARK), { title: 't', markdown: MD, primary: DARK }))).toBe('audience-unknown');
    expect(code(() => svc.create(ownerPhone, { title: 't', markdown: MD, primary: DARK }))).toBe('audience-unknown');
    expect([...store.docIds()]).toHaveLength(0);
    // A scoped session in a known conversation and the owner phone into a shared one still create.
    expect(code(() => svc.create(scoped(SHARED), { title: 't', markdown: MD, primary: SHARED }))).toBeNull();
    expect(code(() => svc.create(ownerPhone, { title: 't', markdown: MD, primary: SHARED }))).toBeNull();
  });

  it('read: an owner-only document whose conversation turns unknown gives owner-reach callers metadata only', () => {
    const s = setup(() => 'owner-only');
    const { id } = s.svc.create(bearer, { title: 'Plan', markdown: MD, primary: OWN });
    expect(s.svc.read(id, bearer).markdown).toBe(MD);
    s.state.audience = () => 'unknown';
    const f = s.svc.facts(id)!;
    expect(f.everShared).toBe(false);
    expect(f.sharingUnknown).toBe(true);
    expect(code(() => s.svc.read(id, bearer))).toBe('unknown-document');
    expect(mayDoDocument({ kind: 'bearer' }, f, 'read-metadata', s.team)).toEqual({ ok: true });
    expect(mayDoDocument({ kind: 'pin-session' }, f, 'read', s.team)).toEqual({ ok: false, reason: 'pin-session' });
    // A passing lookup failure leaves no history: once readable again, content is back.
    s.state.audience = () => 'owner-only';
    expect(s.svc.read(id, bearer).markdown).toBe(MD);
    expect(s.svc.facts(id)!.everShared).toBe(false);
  });

  it('move: an unknown destination is refused before the once-shared comparison', () => {
    const s = setup((ref) => (ref === DARK ? 'unknown' : 'owner-only'));
    const { id } = s.svc.create(bearer, { title: 'Plan', markdown: MD, primary: OWN });
    expect(code(() => s.svc.setPrimary(id, ownerPhone, DARK, depsOf(s.store, id)))).toBe('audience-unknown');
    expect(s.svc.facts(id)!.primary).toBe(OWN);
    // An owner-only destination with a provably owner-only history still moves.
    expect(code(() => s.svc.setPrimary(id, ownerPhone, OWN2, depsOf(s.store, id)))).toBeNull();
    expect(s.svc.facts(id)!.primary).toBe(OWN2);
  });

  it('move: unknown history is refused only where it could change the decision', () => {
    const s = setup((ref) => (ref === DARK ? 'unknown' : ref === SHARED ? 'shared' : 'owner-only'));
    const { id } = s.svc.create(bearer, { title: 'Plan', markdown: MD, primary: OWN });
    // OWN's audience becomes unreadable: the history is uncertain, not shared.
    s.state.audience = (ref) => (ref === OWN || ref === DARK ? 'unknown' : ref === SHARED ? 'shared' : 'owner-only');
    expect(code(() => s.svc.setPrimary(id, ownerPhone, OWN2, depsOf(s.store, id)))).toBe('audience-unknown');
    // Into a shared conversation the history does not matter.
    expect(code(() => s.svc.setPrimary(id, ownerPhone, SHARED, depsOf(s.store, id)))).toBeNull();
    // Now really shared: back into owner-only is the once-shared refusal, as before.
    expect(code(() => s.svc.setPrimary(id, ownerPhone, OWN2, depsOf(s.store, id)))).toBe('once-shared-stays-shared');
  });
});
