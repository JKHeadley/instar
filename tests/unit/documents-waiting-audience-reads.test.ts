/** The Needs-you document list asks for a conversation's audience only for documents that are waiting. */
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
afterEach(() => { for (const d of tmp.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/documents-waiting-audience-reads.test.ts' }); });

const OWN = 'app:44444444-4444-4444-8444-444444444444';
const agent: Caller = { principal: { kind: 'agent', placeKey: `place:${OWN}`, ownerReach: false }, actor: { type: 'agent', placeKey: `place:${OWN}` }, access: {}, reader: { kind: 'place' } };

describe('waitingOnOwner audience reads', () => {
  it('reads the audience once per waiting document, and not at all for the others', () => {
    const kp = generateSigningKeyPair();
    const signer: MachineSigner = { machineId: () => 'A', signerKeyHash: () => signerKeyHashOf(kp.publicKey), sign: (p) => ({ machineId: 'A', signerKeyHash: signerKeyHashOf(kp.publicKey), sig: edSign(p, kp.privateKey) }) };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docwait-')); tmp.push(dir);
    const store = new DocumentStore(dir, { signer, keyLookup: () => ({ status: 'ok', publicKeyPem: kp.publicKey }), standing: () => 'ok' });
    let audienceReads = 0;
    const team: TeamView = {
      personMay: () => false, ownerOnly: (ref) => ref === OWN,
      audience: (ref) => { audienceReads++; return ref === OWN ? 'owner-only' : 'shared'; },
      sessionInPlace: (k, ref) => k === `place:${ref}`, teamRefusal: () => null, sendReachesOwner: () => false,
    };
    const svc = new DocumentService(store, team);
    for (let i = 0; i < 5; i++) svc.create(agent, { title: `Plain ${i}`, markdown: '# Plain\n\nNothing asked.\n', primary: OWN });
    const { id } = svc.create(agent, { title: 'Asked', markdown: '# Ship it?\n\nYes or no.\n', primary: OWN });
    svc.setAsk(id, agent, 'Ship it?');

    audienceReads = 0;
    const waiting = svc.waitingOnOwner();
    expect(waiting.map((x) => x.id)).toEqual([id]);
    expect(waiting[0]).toMatchObject({ title: 'Asked', question: 'Ship it?', primary: OWN });
    expect(audienceReads).toBe(1);
  });
});
