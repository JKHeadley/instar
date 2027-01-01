/** Instar Documents service: create, revise, comment, re-anchor, reply, resolve, send, compare, access (§3.4–3.9). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { DocumentStore } from '../../src/documents/store.js';
import { DocumentService, DocError, type Caller } from '../../src/documents/service.js';
import type { TeamView } from '../../src/documents/access.js';
import { documentsSince } from '../../src/intentAlignment/runtime.js';
import { foldDocument } from '../../src/documents/fold.js';
import { projectText } from '../../src/documents/projection.js';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/documents-service.test.ts' }); });

const OWN = 'app:44444444-4444-4444-8444-444444444444';
const SHARED = 'telegram:500';
const so = { keyHash: 'k', deviceId: 'd', domain: 'instar-docpage-v1' as const, payloadB64: 'e30', host: 'h', timeMs: '1', sig: 's' };

function setup(over: Partial<TeamView> = {}) {
  const kp = generateSigningKeyPair();
  const signer: MachineSigner = { machineId: () => 'A', signerKeyHash: () => signerKeyHashOf(kp.publicKey), sign: (p) => ({ machineId: 'A', signerKeyHash: signerKeyHashOf(kp.publicKey), sig: edSign(p, kp.privateKey) }) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docsvc-')); tmp.push(dir);
  const store = new DocumentStore(dir, { signer, keyLookup: () => ({ status: 'ok', publicKeyPem: kp.publicKey }), standing: () => 'ok' });
  const team: TeamView = {
    personMay: (k, ref) => ref === SHARED && (k === 'mara' || k === 'gus'),
    ownerOnly: (ref) => ref === OWN, sessionInPlace: (k, ref) => k === `place:${ref}`, teamRefusal: () => null, sendReachesOwner: () => false, ...over,
  };
  return { dir, store, svc: new DocumentService(store, team) };
}
const bearer: Caller = { principal: { kind: 'bearer' }, actor: { type: 'agent', placeKey: 'owner-reach' }, access: {}, reader: { kind: 'owner' } };
const sharedAgent: Caller = { principal: { kind: 'agent', placeKey: `place:${SHARED}`, ownerReach: false }, actor: { type: 'agent', placeKey: `place:${SHARED}` }, access: {}, reader: { kind: 'place' } };
const ownerPhone: Caller = { principal: { kind: 'owner-device', client: 'phone', approvedVia: 'phone' }, actor: { type: 'owner-phone', deviceId: 'od', signedOrigin: { ...so, domain: 'instar-device-v1' } }, access: {}, reader: { kind: 'owner' } };
const mara: Caller = { principal: { kind: 'person', personKey: 'mara', tier: 'member', client: 'phone' }, actor: { type: 'person', personKey: 'mara', deviceId: 'dm', client: 'phone', signedOrigin: so }, access: {}, reader: { kind: 'place' } };
const gus: Caller = { principal: { kind: 'person', personKey: 'gus', tier: 'guest', client: 'phone' }, actor: { type: 'person', personKey: 'gus', deviceId: 'dg', client: 'phone', signedOrigin: so }, access: {}, reader: { kind: 'place' } };
const zed: Caller = { principal: { kind: 'person', personKey: 'zed', tier: 'member', client: 'phone' }, actor: { type: 'person', personKey: 'zed', deviceId: 'dz', client: 'phone', signedOrigin: so }, access: {}, reader: { kind: 'place' } };

const MD = '# Plan\n\nWe ship the viewer in three steps.\n\nThe first step is the core library.\n';

describe('DocumentService', () => {
  it('creates an owner-only document and reads it back exactly', () => {
    const { svc } = setup();
    const { id } = svc.create(bearer, { title: 'Onboarding plan', markdown: MD, primary: OWN });
    const r = svc.read(id, bearer);
    expect(r.title).toBe('Onboarding plan');
    expect(r.markdown).toBe(MD);
    expect(r.version?.label).toBe(1);
  });

  it('refuses an owner-reach caller putting a document into a shared conversation', () => {
    const { svc } = setup();
    expect(() => svc.create(bearer, { title: 'x', markdown: MD, primary: SHARED })).toThrow(DocError);
  });

  it('a shared document: members comment, guests read, strangers get not-found, owner-reach sees metadata only', () => {
    const { svc } = setup();
    const { id, versionId } = svc.create(sharedAgent, { title: 'Shared plan', markdown: MD, primary: SHARED });
    const text = projectText(MD).text;
    const start = text.indexOf('three steps');
    const { key } = svc.comment(id, mara, { onVersion: versionId, start, end: start + 'three steps'.length, body: 'Why three?' });
    expect(svc.read(id, gus).markdown).toBe(MD);
    expect(() => svc.comment(id, gus, { onVersion: versionId, start, end: start + 5, body: 'no' })).toThrow(/unknown-document/);
    expect(() => svc.read(id, zed)).toThrow(/unknown-document/);
    expect(() => svc.read(id, bearer)).toThrow(/unknown-document/);
    expect(svc.metadata(id, bearer).title).toBeNull();
    const list = svc.comments(id, sharedAgent);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ key, quote: 'three steps', body: 'Why three?', anchorState: 'ok' });
  });

  it('says which device each person comment and reply came from (originClient), for the page and the agent (bug 2)', () => {
    const { svc } = setup();
    const { id, versionId } = svc.create(sharedAgent, { title: 'Plan', markdown: MD, primary: SHARED });
    const text = projectText(MD).text;
    const start = text.indexOf('three steps');
    const maraComputer: Caller = { ...mara, principal: { ...mara.principal, client: 'browser' } as Caller['principal'], actor: { ...(mara.actor as object), client: 'browser' } as Caller['actor'] };
    const { key: fromComputer } = svc.comment(id, maraComputer, { onVersion: versionId, start, end: start + 5, body: 'From my laptop' });
    const { key: fromPhone } = svc.comment(id, mara, { onVersion: versionId, start, end: start + 5, body: 'From my phone' });
    svc.reply(id, maraComputer, fromPhone, 'Reply from the laptop');
    svc.reply(id, sharedAgent, fromPhone, 'Agent reply');
    const byKey = Object.fromEntries(svc.comments(id, sharedAgent).map((c) => [c.key, c]));
    expect(byKey[fromComputer].originClient).toBe('browser');
    expect(byKey[fromPhone].originClient).toBe('phone');
    expect(byKey[fromPhone].replies.map((r) => r.originClient)).toEqual(['browser', null]);
  });

  it('refuses a comment whose passage is not in the version', () => {
    const { svc } = setup();
    const { id, versionId } = svc.create(sharedAgent, { title: 'Shared', markdown: MD, primary: SHARED });
    expect(() => svc.comment(id, mara, { onVersion: versionId, start: 5, end: 5_000, body: 'x' })).toThrow(/quote-not-in-document/);
  });

  it('keeps a comment on its passage through a revision, and marks a removed passage', () => {
    const { svc } = setup();
    const { id, versionId } = svc.create(sharedAgent, { title: 'Shared', markdown: MD, primary: SHARED });
    const text = projectText(MD).text;
    const s1 = text.indexOf('the core library');
    svc.comment(id, mara, { onVersion: versionId, start: s1, end: s1 + 'the core library'.length, body: 'Which one?' });
    const s2 = text.indexOf('three steps');
    svc.comment(id, mara, { onVersion: versionId, start: s2, end: s2 + 'three steps'.length, body: 'Too many?' });
    svc.revise(id, sharedAgent, { markdown: '# Plan\n\nAn introduction paragraph.\n\nWe ship the viewer soon.\n\nThe first step is the core library.\n' });
    const byBody = Object.fromEntries(svc.comments(id, sharedAgent).map((c) => [c.body, c.anchorState]));
    expect(byBody['Which one?']).toBe('ok');
    expect(byBody['Too many?']).toBe('orphaned');
  });

  it('a comment stays on the version it was made on, quotes the original text, and never jumps to unrelated words', () => {
    const { svc } = setup();
    const v1md = '# Plan\n\nWe ship the viewer in three steps.\n\nThe first step is the core library.\n';
    const { id, versionId: v1 } = svc.create(sharedAgent, { title: 'Shared', markdown: v1md, primary: SHARED });
    const t1 = projectText(v1md).text;
    const s = t1.indexOf('three steps');
    const { key } = svc.comment(id, mara, { onVersion: v1, start: s, end: s + 'three steps'.length, body: 'Too many?' });
    // Version 2 drops the sentence; an unrelated section now happens to say "three steps".
    const v2md = `# Plan\n\nWe ship the viewer soon.\n\n${'Background on vendors and budgets. '.repeat(30)}\n\n## Appendix\n\nThe fire drill has three steps for every floor.\n`;
    const { versionId: v2 } = svc.revise(id, sharedAgent, { markdown: v2md });
    const onLatest = svc.comments(id, sharedAgent).find((c) => c.key === key)!;
    expect(onLatest).toMatchObject({ quote: 'three steps', anchorState: 'orphaned', onVersion: v1, onVersionLabel: 1 });
    expect(onLatest.start).toBeUndefined();
    // On its own version it sits exactly where it was highlighted.
    const onOwn = svc.comments(id, sharedAgent, 'open', v1).find((c) => c.key === key)!;
    expect(onOwn).toMatchObject({ quote: 'three steps', anchorState: 'ok', start: s, end: s + 'three steps'.length });
    expect(svc.comments(id, sharedAgent, 'open', v2).find((c) => c.key === key)!.anchorState).toBe('orphaned');
  });

  it('an edited passage keeps the original quote and reports the new wording separately', () => {
    const { svc } = setup();
    const md = '# Plan\n\nThe first step is to build the core library and its storage layer.\n';
    const { id, versionId } = svc.create(sharedAgent, { title: 'Shared', markdown: md, primary: SHARED });
    const t = projectText(md).text;
    const q = 'build the core library and its storage layer';
    const s = t.indexOf(q);
    svc.comment(id, mara, { onVersion: versionId, start: s, end: s + q.length, body: 'Scope?' });
    svc.revise(id, sharedAgent, { markdown: md.replace('its storage layer', 'its storage layers') });
    const c = svc.comments(id, sharedAgent)[0];
    expect(c.quote).toBe(q);
    if (c.anchorState === 'edited') expect(c.nowReads).toContain('storage layers');
    else expect(c.anchorState).toBe('ok');
  });

  it('replies, resolves own comments, records a Send, and compares versions', () => {
    const { svc } = setup();
    const { id, versionId } = svc.create(sharedAgent, { title: 'Shared', markdown: MD, primary: SHARED });
    const text = projectText(MD).text; const s = text.indexOf('three steps');
    const { key } = svc.comment(id, mara, { onVersion: versionId, start: s, end: s + 11, body: 'Why?' });
    svc.reply(id, sharedAgent, key, 'Because of review.');
    expect(svc.recordSend(id, mara, { batchId: `${Date.now()}-${'5'.repeat(8)}-5555-4555-8555-${'5'.repeat(12)}`, messageRequestId: 'r1' }).covered).toHaveLength(1);
    expect(() => svc.resolve(id, gus, key, true)).toThrow(/unknown-document/);
    svc.resolve(id, mara, key, true);
    expect(svc.comments(id, sharedAgent, 'open')).toHaveLength(0);
    expect(svc.comments(id, sharedAgent, 'resolved')[0].replies[0].body).toBe('Because of review.');
    const { versionId: v2 } = svc.revise(id, sharedAgent, { markdown: MD.replace('three', 'two') });
    const diff = svc.compare(id, sharedAgent, versionId, v2);
    expect(diff.ops.some((o) => o.op === 'ins' && o.text.includes('two'))).toBe(true);
  });

  it('only the owner phone may move; members may not revise someone else\'s document', () => {
    const { svc } = setup();
    const { id } = svc.create(sharedAgent, { title: 'Shared', markdown: MD, primary: SHARED });
    expect(() => svc.revise(id, mara, { markdown: 'x' })).toThrow(/unknown-document/);
    expect(svc.revise(id, ownerPhone, { markdown: 'owner edit' }).label).toBe(2);
  });

  it('lists a conversation\'s documents filtered to the caller', () => {
    const { svc } = setup();
    svc.create(sharedAgent, { title: 'A', markdown: MD, primary: SHARED });
    svc.create(bearer, { title: 'Private', markdown: MD, primary: OWN });
    expect(svc.listForConversation(SHARED, mara)).toHaveLength(1);
    expect(svc.listForConversation(OWN, mara)).toHaveLength(0);
    expect(svc.listForConversation(SHARED, bearer)[0].title).toBeNull();
  });
});

it('keeps one reference per target and never restores an explicitly removed reference', () => {
  const { svc, store } = setup();
  const { id } = svc.create(bearer, { title: 'Source', markdown: MD, primary: OWN });
  const target = svc.create(bearer, { title: 'Target', markdown: MD, primary: OWN }).id;
  const to = `doc:${target}` as const;
  const text = `/docs/${target}?a=1 and /docs/${target}. Also /docs/${id} and /docs/${target}extra`;
  expect(typeof svc.linkSavedReferences).toBe('function');
  const save = () => svc.linkSavedReferences(id, bearer, text, () => true);
  save();
  save();
  expect(store.rowsOf(id).filter(r => r.eventKind === 'link')).toHaveLength(1);
  store.append(id, { eventKind: 'unlink', kind: 'references', to }, {
    actor: bearer.actor, access: bearer.access, primaryRow: svc.read(id, bearer).state.primaryRowKey,
  });
  save();
  expect(svc.read(id, bearer).state.links.size).toBe(0);
  expect(store.rowsOf(id).filter(r => r.eventKind === 'link')).toHaveLength(1);
});

it('finds bold, table, HTML, quoted and ellipsis addresses without matching longer paths', () => {
  const { svc, store } = setup();
  const { id } = svc.create(bearer, { title: 'Source', markdown: MD, primary: OWN });
  const ids = Array.from({ length: 6 }, (_, i) => '00000000-0000-4000-8000-00000000000' + i);
  const [a, b, c, d, e, f] = ids.map(x => '/docs/' + x);
  const text = '**https://example.org' + a + '** |' + b + '| <b>' + c + '</b> “' + d + '” ' + e + '… ' +
    [f + 'extra', f + '.html', f + '/data', f + '-extra', f + '_extra'].join(' ');
  expect(typeof svc.linkSavedReferences).toBe('function');
  svc.linkSavedReferences(id, bearer, text, () => true);
  expect(store.rowsOf(id).flatMap(row => row.eventKind === 'link' ? [row.to] : []).sort()).toEqual(ids.slice(0, 5).map(x => 'doc:' + x));
});

it('checks at most fifty new targets per save and continues past existing links on the next save', () => {
  const { svc } = setup();
  const { id } = svc.create(bearer, { title: 'Index', markdown: MD, primary: OWN });
  const text = Array.from({ length: 51 }, (_, i) => '/docs/00000000-0000-4000-8000-' + String(i).padStart(12, '0')).join(' ');
  expect(typeof svc.linkSavedReferences).toBe('function');
  for (const size of [50, 51]) {
    let checks = 0;
    svc.linkSavedReferences(id, bearer, text, () => { checks++; return true; });
    expect(checks).toBe(size === 50 ? 50 : 1);
    expect(svc.read(id, bearer).state.links.size).toBe(size);
  }
});

it('proves only complete readable versions in the exact project', () => {
  let known = true;
  const { svc } = setup({ audience: () => known ? 'owner-only' : 'unknown' });
  const { id, versionId } = svc.create(bearer, { title: 'Private', markdown: 'One', primary: OWN });
  expect(svc.publishedVersion(OWN, id, 1)).toBe(versionId);
  expect(svc.publishedVersion(OWN, id, 2)).toBeNull();
  expect(svc.publishedVersion(SHARED, id, 1)).toBeNull();
  expect(svc.publishedVersion(OWN, '22222222-3333-4444-8555-666666666666', 1)).toBeNull();
  const v = svc.revise(id, bearer, { markdown: 'Two' });
  expect(svc.publishedVersion(OWN, id, 1)).toBe(v.versionId);
  expect(svc.publishedVersion(OWN, id, 2)).toBe(v.versionId);
  const newer = svc.revise(id, bearer, { markdown: 'Three' });
  expect(svc.publishedVersion(OWN, id, 2)).toBe(newer.versionId);
  known = false;
  expect(svc.publishedVersion(OWN, id, 1)).toBeNull();
});

it('lists primary documents before discussions and never revives a removed discussion', () => {
  const { svc, store } = setup({ ownerOnly: () => true });
  const to = 'telegram:12';
  const { id } = svc.create(bearer, { title: 'Clover', markdown: MD, primary: OWN });
  svc.create(bearer, { title: 'Reeds', markdown: MD, primary: to });
  svc.link(id, bearer, { to, kind: 'discusses', reason: 'Planting list' }, () => true);
  const save = () => svc.linkSavedReferences(id, bearer, '/dashboard/console/#/work/chats?c=telegram%3A12', () => true);
  save();
  expect(svc.listForConversation(to, bearer).map(d => d.title)).toEqual(['Reeds', 'Clover']);
  expect(svc.listForConversation(to, gus)).toEqual([]);
  const state = svc.read(id, bearer).state;
  expect(svc.linkReason(id, state.links.get('discusses|' + to)?.reasonHash)).toBe('Planting list');
  store.append(id, { eventKind: 'unlink', kind: 'discusses', to }, {
    actor: bearer.actor, access: bearer.access, primaryRow: state.primaryRowKey,
  });
  save();
  expect(store.rowsOf(id).filter(r => r.eventKind === 'link')).toHaveLength(1);
  expect(svc.listForConversation(to, bearer).map(d => d.title)).toEqual(['Reeds']);
});

it('limits discussion checks and skips saved targets on the next pass', () => {
  const { svc } = setup();
  const { id } = svc.create(bearer, { title: 'Garden', markdown: MD, primary: OWN });
  const addresses = Array.from({ length: 51 }, (_, i) => '/dashboard/console/#/work/chats?c=telegram%3A' + (i + 1)).join(' ');
  for (const expected of [50, 1, 0]) {
    let checks = 0;
    svc.linkSavedReferences(id, bearer, addresses, () => { checks++; return true; });
    expect(checks).toBe(expected);
  }
  expect(svc.read(id, bearer).state.links.size).toBe(51);
});

it('recovers a discussion from old visible versions without reviving a hidden removal', () => {
  const { svc, store } = setup({ ownerOnly: () => true });
  const to = 'telegram:12';
  const agent: Caller = { ...bearer, actor: { type: 'agent', placeKey: 'telegram:topic:12' }, access: { garden: 1 } };
  const first: Caller = { ...agent, actor: { type: 'agent', placeKey: OWN } };
  const { id } = svc.create(first, { title: 'Beds', markdown: MD, primary: OWN });
  svc.revise(id, agent, { markdown: 'More beds' });
  svc.revise(id, bearer, { markdown: 'Job report' });
  const before = store.rowsOf(id);
  const narrow = () => foldDocument(id, store.rowsOf(id), {
    kind: 'person', personKey: 'fern', grants: [{ stream: 'garden', seq: 1, grantRowKey: 'garden#1' }],
  });
  for (const view of [narrow(), svc.read(id, bearer).state, narrow()]) {
    expect(view.primary).toBe(OWN);
    expect([...view.links.values()]).toEqual([{ kind: 'discusses', to }]);
  }
  expect(store.rowsOf(id)).toEqual(before);
  expect(foldDocument(id, before, { kind: 'person', personKey: 'fern', grants: [] }).links.size).toBe(0);
  const last = before[before.length - 1];
  svc.setPrimary(id, { ...ownerPhone, access: { garden: 1 } }, 'telegram:14', { [last.origin + '/' + last.incarnation]: last.seq });
  // The first save was in its then-primary place. The move must not turn it into a discussion.
  expect([...narrow().links.keys()]).toEqual(['discusses|' + to]);
  store.append(id, { eventKind: 'unlink', kind: 'discusses', to }, {
    actor: bearer.actor, access: {}, primaryRow: narrow().primaryRowKey,
  });
  svc.revise(id, agent, { markdown: 'New chart' });
  expect(narrow().links.size).toBe(0);
  expect(svc.read(id, bearer).state.links.size).toBe(0);
});

it('keeps historical discussions out of the first-seen delivery check', () => {
  const { dir, svc } = setup({ ownerOnly: () => true });
  const to = 'telegram:12';
  const own = () => svc.listForConversation(to, bearer, { primaryOnly: true });
  const scan = () => documentsSince(dir, own(), to, new Date(1).toISOString(), () => 2);
  svc.create(bearer, { title: 'Original', markdown: MD, primary: to });
  expect(scan()).toEqual([]);
  svc.create({ ...bearer, actor: { type: 'agent', placeKey: 'telegram:topic:12' } },
    { title: 'Old discussion', markdown: MD, primary: OWN });
  svc.create(bearer, { title: 'New plan', markdown: MD, primary: to });
  expect(svc.listForConversation(to, bearer)).toHaveLength(3);
  expect(scan().map(d => d.title)).toEqual(['New plan']);
});
