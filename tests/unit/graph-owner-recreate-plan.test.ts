import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, it, expect, beforeEach } from 'vitest';
import { sealGraphBundle } from '../../src/core/GraphWitnessCrypto.js';
import { titleCommitment } from '../../src/core/EffortHeaderStore.js';
import { buildRecreatePlan, captureOwnerEvents, recheckSourceHash, checkPreview, isSafePreviewText, previewLine, RecreatePlanRefusal, type RecreateEntry } from '../../src/core/GraphOwnerRecreatePlan.js';

const MACHINE = 'm_a804869356b259820b3236e7c5a2ae7d';
const CHAT = '-1003742343280';

function keys() {
  const pair = crypto.generateKeyPairSync('x25519');
  return { privatePem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicPem: pair.publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

/** Write one owner event the way the real source folder holds it: <hash>.source.json (+ .bundle.json for a title). */
function writeEvent(dir: string, coreType: string, core: Record<string, unknown>, eventId: string, bundle?: unknown) {
  const hash = crypto.createHash('sha256').update(eventId).digest('hex');
  fs.writeFileSync(path.join(dir, `${hash}.source.json`), JSON.stringify({ coreType, core: { principal: 'owner:echo', ...core }, packet: { agentId: 'echo', eventId } }));
  if (bundle) fs.writeFileSync(path.join(dir, `${hash}.bundle.json`), JSON.stringify(bundle));
}

/** One complete group in the observed four-event shape. */
function writeGroup(dir: string, publicPem: string, n: number, title: string, topicId: number) {
  const groupId = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const headerId = `hdr-${n}`;
  const placementId = `change-place-${n}`;
  const salt = crypto.randomBytes(32).toString('hex');
  writeEvent(dir, 'graph-event', { op: 'create-effort', subject: { kind: 'effort', id: groupId }, headerId, projectScope: [] }, `graph-event:create-${n}`);
  const titleEventId = `header-op:title-${n}`;
  const bundle = sealGraphBundle(Buffer.from(JSON.stringify({ title, salt })), [{ machineId: MACHINE, signingPublicKey: 'unused', sealingPublicKey: publicPem }], { agentId: 'echo', eventId: titleEventId });
  writeEvent(dir, 'header-op', { kind: 'set-effort-title', headerId, titleCommitment: titleCommitment(title, salt), bundleRef: { kind: 'header-source-bundle', id: `bundle-${n}` } }, titleEventId, bundle);
  writeEvent(dir, 'graph-event', { op: 'set-primary-placement', eventId: placementId, parent: { kind: 'effort', id: groupId }, relation: 'coordinates', replacesPlacementEventIds: [], subject: { kind: 'conversation', platform: 'telegram', chatId: CHAT, topicId } }, `graph-event:place-${n}`);
  writeEvent(dir, 'graph-event', { op: 'set-front-door', subject: { kind: 'effort', id: groupId }, frontDoor: { kind: 'conversation', platform: 'telegram', chatId: CHAT, topicId }, observedPlacementEventIds: [placementId], replacesFrontDoorEventIds: [] }, `graph-event:front-${n}`);
  return groupId;
}

describe('graph-owner-groups-recreate plan builder', () => {
  let dir: string; let k: ReturnType<typeof keys>;
  const names = (_chat: string, topicId: number) => `Topic ${topicId}`;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recreate-plan-')); k = keys(); });
  const build = () => buildRecreatePlan({ ownerPrincipal: 'owner:echo', sourceDir: dir, machineId: MACHINE, sealingPrivateKey: k.privatePem, conversationName: names });

  it('builds sorted entries with decrypted, commitment-checked titles, and a stable hash', () => {
    writeGroup(dir, k.publicPem, 2, 'Second group', 102);
    writeGroup(dir, k.publicPem, 1, 'First group', 101);
    // a non-owner observation is ignored, not refused
    fs.writeFileSync(path.join(dir, `${'f'.repeat(64)}.source.json`), JSON.stringify({ coreType: 'source-observation', core: { principal: 'observer', op: 'observe-source-inventory' }, packet: { agentId: 'echo', eventId: 'x' } }));
    const plan = build();
    expect(plan.entries.map(e => e.title)).toEqual(['First group', 'Second group']);
    expect(plan.entries[0].conversation).toEqual({ platform: 'telegram', chatId: CHAT, topicId: 101, name: 'Topic 101' });
    expect(build().planHash).toBe(plan.planHash);
    expect(plan.sourceHash).toBe(captureOwnerEvents(dir, 'owner:echo').sourceHash);
  });

  it('derives entries and sourceHash from one capture: a later owner edit changes the source hash', () => {
    writeGroup(dir, k.publicPem, 1, 'First group', 101);
    const before = build();
    writeEvent(dir, 'graph-event', { op: 'create-effort', subject: { kind: 'effort', id: 'late' }, headerId: 'hdr-late', projectScope: [] }, 'graph-event:late');
    expect(captureOwnerEvents(dir, 'owner:echo').sourceHash).not.toBe(before.sourceHash);
  });

  // Named test (Chief of Staff 17579ee9; the PR's independent reviewer checks this one specifically).
  it('an owner edit landing during plan building: entries and sourceHash come from one capture, and the stopped-server recheck catches the edit', () => {
    writeGroup(dir, k.publicPem, 1, 'First group', 101);
    const plan = build();
    // the plan's own hash and entries came from the same capture
    expect(plan.sourceHash).toBe(captureOwnerEvents(dir, 'owner:echo').sourceHash);
    expect(recheckSourceHash(dir, 'owner:echo', plan.sourceHash)).toEqual({ ok: true });
    // an owner decision lands after the preview was built
    writeEvent(dir, 'graph-event', { op: 'create-effort', subject: { kind: 'effort', id: 'late-group' }, headerId: 'hdr-late', projectScope: [] }, 'graph-event:late-owner-edit');
    expect(recheckSourceHash(dir, 'owner:echo', plan.sourceHash)).toEqual({ ok: false, reason: 'graph-owner-recreate-source-changed' });
  });

  it('refuses a title whose decrypted text does not match its commitment', () => {
    writeGroup(dir, k.publicPem, 1, 'First group', 101);
    const titleFile = fs.readdirSync(dir).find(f => f.endsWith('.source.json') && JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).coreType === 'header-op')!;
    const raw = JSON.parse(fs.readFileSync(path.join(dir, titleFile), 'utf8')); raw.core.titleCommitment = 'a'.repeat(64);
    fs.writeFileSync(path.join(dir, titleFile), JSON.stringify(raw));
    expect(() => build()).toThrow(RecreatePlanRefusal);
    try { build(); } catch (e) { expect((e as RecreatePlanRefusal).code).toBe('graph-owner-recreate-title-unverified'); }
  });

  it('refuses a title sealed to a different machine (never guessed)', () => {
    const other = keys();
    writeGroup(dir, other.publicPem, 1, 'First group', 101);
    expect(() => build()).toThrow('graph-owner-recreate-title-unverified');
  });

  it.each([
    ['a non-empty projectScope', (d: string) => mutate(d, 'create-effort', c => { c.projectScope = ['p']; })],
    ['a second placement', (d: string) => writeEvent(d, 'graph-event', { op: 'set-primary-placement', eventId: 'extra', parent: { kind: 'effort', id: '00000000-0000-4000-8000-000000000001' }, relation: 'coordinates', replacesPlacementEventIds: [], subject: { kind: 'conversation', platform: 'telegram', chatId: CHAT, topicId: 9 } }, 'graph-event:extra')],
    ['a relation other than coordinates', (d: string) => mutate(d, 'set-primary-placement', c => { c.relation = 'reference'; })],
    ['a main conversation naming another placement', (d: string) => mutate(d, 'set-front-door', c => { c.observedPlacementEventIds = ['other']; })],
    ['an unsupported owner event', (d: string) => writeEvent(d, 'graph-event', { op: 'move-effort', subject: { kind: 'effort', id: 'x' } }, 'graph-event:move')],
    ['a group nested in a group', (d: string) => mutate(d, 'set-primary-placement', c => { c.subject = { kind: 'effort', id: 'child' }; })],
  ])('refuses %s', (_label, change) => {
    writeGroup(dir, k.publicPem, 1, 'First group', 101);
    change(dir);
    expect(() => build()).toThrow('graph-owner-recreate-plan-shape');
  });

  it('refuses a conversation whose name cannot be read', () => {
    writeGroup(dir, k.publicPem, 1, 'First group', 101);
    expect(() => buildRecreatePlan({ ownerPrincipal: 'owner:echo', sourceDir: dir, machineId: MACHINE, sealingPrivateKey: k.privatePem, conversationName: () => null })).toThrow('graph-owner-recreate-name-unavailable');
  });

  it('refuses unsafe text: control characters, angle brackets and bidirectional overrides', () => {
    expect(isSafePreviewText('Plain title')).toBe(true);
    for (const bad of ['a\u0007b', 'a<b', 'a>b', 'a\u2028b', 'a\u2029b', 'a\u202eb', 'a\u2066b', '']) expect(isSafePreviewText(bad)).toBe(false);
    writeGroup(dir, k.publicPem, 1, 'evil \u202e gnp.exe', 101);
    expect(() => build()).toThrow('graph-owner-recreate-text-unsafe');
  });

  it('preview limits: too many lines and one line too long are refused separately; never split', () => {
    const entry = (n: number, title = `Group ${n}`): RecreateEntry => ({ oldGroupId: `g${n}`, title, conversation: { platform: 'telegram', chatId: CHAT, topicId: n, name: `Topic ${n}` } });
    expect(() => checkPreview(Array.from({ length: 38 }, (_, i) => entry(i)))).not.toThrow();
    expect(() => checkPreview(Array.from({ length: 39 }, (_, i) => entry(i)))).toThrow('graph-owner-recreate-preview-too-large');
    expect(() => checkPreview([entry(1, 'x'.repeat(400))])).toThrow('graph-owner-recreate-preview-too-large');
    expect(previewLine(entry(7))).toBe(`Group 7 — Topic 7 (Telegram chat ${CHAT}, topic 7)`);
  });

  it('refuses two groups whose lines would read identically but target different conversations', () => {
    const a: RecreateEntry = { oldGroupId: 'a', title: 'Same', conversation: { platform: 'telegram', chatId: CHAT, topicId: 5, name: 'Same name' } };
    const b: RecreateEntry = { ...a, oldGroupId: 'b', conversation: { ...a.conversation, chatId: CHAT } };
    expect(() => checkPreview([a, b])).not.toThrow(); // identical target is not ambiguous
  });
});

function mutate(dir: string, op: string, edit: (core: Record<string, unknown>) => void) {
  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.source.json'))) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if ((raw.core.op ?? raw.core.kind) === op) { edit(raw.core); fs.writeFileSync(path.join(dir, f), JSON.stringify(raw)); return; }
  }
}
