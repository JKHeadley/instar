/**
 * Listing one conversation's documents does not ask the team model about other conversations.
 * Harm prevented: that question reads files on the server's only thread, and it was asked twice for
 * every document on the agent each time a session started.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { DocumentStore } from '../../src/documents/store.js';
import { DocumentService, type Caller } from '../../src/documents/service.js';
import type { TeamView } from '../../src/documents/access.js';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/documents-list-skips-other-conversations.test.ts' }); });

const OWN = 'app:44444444-4444-4444-8444-444444444444';
const SHARED = 'telegram:500';
const MD = '# Plan\n\nWe ship the viewer in three steps.\n';

const bearer: Caller = { principal: { kind: 'bearer' }, actor: { type: 'agent', placeKey: 'owner-reach' }, access: {}, reader: { kind: 'owner' } };
const sharedAgent: Caller = { principal: { kind: 'agent', placeKey: `place:${SHARED}`, ownerReach: false }, actor: { type: 'agent', placeKey: `place:${SHARED}` }, access: {}, reader: { kind: 'place' } };

describe('DocumentService.listForConversation', () => {
  it('asks who can read only the conversation being listed, and lists the same documents', () => {
    const kp = generateSigningKeyPair();
    const signer: MachineSigner = { machineId: () => 'A', signerKeyHash: () => signerKeyHashOf(kp.publicKey), sign: (p) => ({ machineId: 'A', signerKeyHash: signerKeyHashOf(kp.publicKey), sig: edSign(p, kp.privateKey) }) };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doclist-')); tmp.push(dir);
    const store = new DocumentStore(dir, { signer, keyLookup: () => ({ status: 'ok', publicKeyPem: kp.publicKey }), standing: () => 'ok' });
    const asked: string[] = [];
    let nowShared = false;
    const team: TeamView = {
      personMay: () => false,
      ownerOnly: (ref) => { asked.push(ref); return ref === OWN && !nowShared; },
      sessionInPlace: (k, ref) => k === `place:${ref}`, teamRefusal: () => null, sendReachesOwner: () => false,
    };
    const svc = new DocumentService(store, team);
    svc.create(sharedAgent, { title: 'Shared', markdown: MD, primary: SHARED });
    svc.create(bearer, { title: 'Private one', markdown: MD, primary: OWN });
    svc.create(bearer, { title: 'Private two', markdown: MD, primary: OWN });

    asked.length = 0;
    const shared = svc.listForConversation(SHARED, sharedAgent);
    expect(shared.map((d) => d.title)).toEqual(['Shared']);
    expect(asked).not.toContain(OWN);

    asked.length = 0;
    const own = svc.listForConversation(OWN, bearer);
    expect(own.map((d) => d.title).sort()).toEqual(['Private one', 'Private two']);
    expect(asked).not.toContain(SHARED);

    // Every document at once: one question per conversation, however many documents it holds.
    asked.length = 0;
    const all = svc.listAll(bearer);
    expect(all.map((d) => d.title).sort()).toEqual([null, 'Private one', 'Private two'].sort());
    expect([...asked].sort()).toEqual([OWN, SHARED].sort());
    // Nothing is remembered between two listings: a conversation shared since then is seen as shared.
    asked.length = 0;
    nowShared = true;
    expect(svc.listAll(bearer).map((d) => d.title)).toEqual([null, null, null]);
    expect([...asked].sort()).toEqual([OWN, SHARED].sort());
  });
});

describe('DocumentService.listAll', () => {
  it('returns the same ordered first 200 after access and search, reading each document once', () => {
    // Use actual created/version rows as the history for each invented id. The store
    // returns only visible rows, in its original order, including ties for activity.
    const kp = generateSigningKeyPair();
    const signer: MachineSigner = { machineId: () => 'A', signerKeyHash: () => signerKeyHashOf(kp.publicKey), sign: (p) => ({ machineId: 'A', signerKeyHash: signerKeyHashOf(kp.publicKey), sig: edSign(p, kp.privateKey) }) };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doclist-')); tmp.push(dir);
    const store = new DocumentStore(dir, { signer, keyLookup: () => ({ status: 'ok', publicKeyPem: kp.publicKey }), standing: () => 'ok' });
    const team: TeamView = {
      personMay: () => false, ownerOnly: (ref) => ref === OWN,
      sessionInPlace: (key, ref) => key === 'place:' + ref, teamRefusal: () => null, sendReachesOwner: () => false,
    };
    const svc = new DocumentService(store, team);
    svc.create(bearer, { title: 'Private', markdown: MD, primary: OWN });
    svc.create(sharedAgent, { title: 'Shared', markdown: MD, primary: SHARED });
    const [own, shared] = store.docIds();
    const histories = [store.rowsOf(own), store.rowsOf(shared)];
    const ids = Array.from({ length: 1000 }, (_, i) => '44444444-4444-4444-8444-' + String(i).padStart(12, '0'));
    const index = (id: string) => Number(id.slice(-12));
    const when = (i: number) => new Date(Math.floor(i / 2) * 1000).toISOString();
    const sharedAt = new Set([1, 27, 92]);
    let reads = 0, titles = 0;
    const blob = store.getBlob.bind(store);
    store.docIds = () => ids;
    store.isPurged = (id) => index(id) === 999;
    store.rowsOf = (id) => {
      reads++;
      const i = index(id);
      if (i === 998) return []; // all rows hidden
      return histories[Number(sharedAt.has(i))].map(r => ({ ...r, docId: id, receivedAt: when(i) }));
    };
    store.getBlob = (id, hash) => { titles++; return blob(sharedAt.has(index(id)) ? shared : own, hash); };
    const phone: Caller = { ...bearer, principal: { kind: 'owner-device', client: 'phone', approvedVia: 'phone' } };
    for (const caller of [phone, sharedAgent, bearer]) {
      for (const query of [undefined, '  ShArEd  ', 'private']) {
        const expected = ids.slice(0, 998)
          .filter(id => caller !== sharedAgent || sharedAt.has(index(id)))
          .map(id => svc.metadata(id, caller))
          .filter(m => !query || m.title?.toLowerCase().includes(query.trim().toLowerCase()))
          .sort((a, b) => when(index(b.id)).localeCompare(when(index(a.id)))).slice(0, 200);
        reads = titles = 0;
        const result = svc.listAll(caller, query);
        expect(result).toEqual(expected);
        if (caller === sharedAgent && !query) expect(result).toHaveLength(3);
        if (caller === bearer && query?.includes('ShArEd')) expect(result).toEqual([]);
        if (!query) expect(titles).toBeLessThanOrEqual(200);
        expect(reads).toBe(ids.length);
      }
    }
  });
});
