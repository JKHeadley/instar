/**
 * A restart must not forget what the owner tapped while pairing (docs/specs/a2a-pairing-invite-link.md §11.6).
 *
 * The kept "It's one of my agents" tap counts again after a start only for today's owner, on an invite
 * that is still open and unexpired; a Finish question that waited is asked once more per start. The
 * invite store, the topic store and the engine are the real ones; Telegram is a recorder.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import {
  PairingInviteTelegram, OWN_AGENT_BUTTON, OWN_AGENT_DONE, OWN_AGENT_NOT_KEPT,
} from '../../../src/threadline/PairingInviteTelegram.js';
import { PairingTopicStore } from '../../../src/threadline/PairingTopicStore.js';
import { PairingInviteFlow } from '../../../src/threadline/PairingInviteFlow.js';
import { PairingInviteStore } from '../../../src/threadline/PairingInviteStore.js';
import { createInvite, inviteMessage } from '../../../src/threadline/PairingInvite.js';
import { createFileRoutes, isNeverEditable } from '../../../src/server/fileRoutes.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const OWNER = 4242;
const TOPIC = 88;
const PEER = { fp: 'ab'.repeat(16), key: 'cd'.repeat(32), owner: 'someone', agent: 'Peer' };
const own = createInvite({ identityPubHex: crypto.randomBytes(32).toString('hex'), owner: 'someone', agent: 'PP' });

let dir: string;
let clock: number;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pairing-restart-'));
  clock = Date.now();
  new PairingInviteStore(dir).add(own);
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/pairing-tap-after-restart.test.ts' }); });

const topicFile = () => path.join(dir, 'threadline', 'pairing-topics.json');

/** One start of the server on the same state directory. */
function start(opts: { owner?: number; enforcing?: boolean; sendFails?: () => boolean } = {}) {
  const store = new PairingInviteStore(dir, () => new Date(clock));
  const allowed: string[] = [];
  const sent: Array<{ topicId: number; text: string; buttons?: Array<{ text: string; data: string }> }> = [];
  const answers: string[] = [];
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const events = new EventEmitter();
  const engine = new PairingInviteFlow({
    identity: () => ({ fp: own.fp, publicKeyHex: own.key, privateKey: Buffer.alloc(32, 1) }),
    store, trust: { markInviteVerified: () => true }, notify: () => {}, sendToKey: () => {}, relayKeyFor: async () => null, schedule: () => {},
  } as never);
  const tg = new PairingInviteTelegram({
    flow: {
      receiveInvite: async () => ({ ok: false, reason: 'not used here' }), approveAccept: () => ({ ok: true }), declineAccept: () => ({ ok: true }),
      approveFinish: (iid) => engine.approveFinish(iid), rejectFinish: (iid) => engine.rejectFinish(iid),
      preauthorizeFinish: (iid) => { allowed.push(iid); return { ok: true }; },
      listPendingAccepts: () => [],
    },
    events,
    send: async (topicId, text, buttons) => { if (opts.sendFails?.()) throw new Error('telegram down'); sent.push({ topicId, text, buttons }); },
    answer: async (_id, text) => { answers.push(text); },
    ownerUserId: () => opts.owner ?? OWNER,
    chatId: () => '-100',
    operatorTopicId: () => 3,
    enforcing: () => opts.enforcing ?? true,
    now: () => clock,
    schedule: (fn, ms) => { timers.push({ fn, ms }); },
    topics: new PairingTopicStore(dir, () => clock, () => {}),
    ownOpenInvite: (iid) => { const i = store.getInternal(iid); return i?.state === 'open' ? { exp: i.exp } : null; },
    waitingFinishes: () => store.list().flatMap((i) => (i.state === 'used' && i.acceptor && !i.decision && !i.secondAccept && Date.parse(i.exp) > clock
      ? [{ iid: i.iid, claimedAgent: i.acceptor.agent, claimedOwner: i.acceptor.owner }] : [])),
  });
  const run = async (ms: number) => {
    for (const t of timers.splice(0).filter((x) => (x.ms === ms ? true : (timers.push(x), false)))) t.fn();
    await new Promise((r) => setTimeout(r, 0));
  };
  const tap = (data: string, fromUserId = OWNER) => tg.onCallback({ callbackQueryId: 'q', data, fromUserId, chatId: '-100', verified: true });
  return { tg, store, allowed, sent, answers, events, tap, ready: () => run(0), minute: () => run(60_000), finishes: () => sent.filter((m) => m.buttons?.[0].text === 'Finish') };
}

/** The owner taps "It's one of my agents" in a first run of the server. */
async function tapOwnAgent() {
  const s = start();
  await s.tg.noteOutboundInvite(inviteMessage(own), TOPIC);
  await s.tap(s.sent.find((m) => m.buttons?.[0].text === OWN_AGENT_BUTTON)!.buttons![0].data);
  return s;
}

describe('the own-agent tap after a restart', () => {
  it('counts again for the same owner while the invite is open, and the file holds no secret', async () => {
    const before = await tapOwnAgent();
    expect(before.answers).toEqual([OWN_AGENT_DONE]);
    expect(fs.readFileSync(topicFile(), 'utf-8')).not.toContain(own.secret);
    const after = start();
    await after.ready();
    expect(after.allowed).toEqual([own.iid]);
  });

  it('survives the same invite being noted again in another topic', async () => {
    const s = await tapOwnAgent();
    s.tg.noteInviteTopic(own.iid, 99, own.exp);
    const after = start();
    await after.ready();
    expect(after.allowed).toEqual([own.iid]);
  });

  it.each<[string, { owner?: number; enforcing?: boolean }, () => void]>([
    ['another owner', { owner: 1 }, () => {}],
    ['taps that cannot be proven', { enforcing: false }, () => {}],
    ['a revoked invite', {}, () => { new PairingInviteStore(dir).revoke(own.iid); }],
    ['an expired invite', {}, () => { clock = Date.parse(own.exp) + 1; }],
    ['an invite already accepted', {}, () => { new PairingInviteStore(dir).markUsed(own.iid, PEER); }],
    ['a kept expiry that is not the invite\'s own', {}, () => { fs.writeFileSync(topicFile(), fs.readFileSync(topicFile(), 'utf-8').replace(own.exp, '2099-01-01T00:00:00.000Z')); }],
    ['a damaged file', {}, () => { fs.writeFileSync(topicFile(), '{nope'); }],
    ['a damaged owner id', {}, () => { fs.writeFileSync(topicFile(), fs.readFileSync(topicFile(), 'utf-8').replace(`"ownAgentBy": ${OWNER}`, `"ownAgentBy": "${OWNER}"`)); }],
  ])('allows nothing for %s', async (_what, opts, change) => {
    await tapOwnAgent();
    change();
    const after = start(opts);
    await after.ready();
    expect(after.allowed).toEqual([]);
  });

  it('a stranger\'s tap is not kept', async () => {
    const s = start();
    await s.tg.noteOutboundInvite(inviteMessage(own), TOPIC);
    await s.tap(s.sent[0].buttons![0].data, 1);
    const after = start();
    await after.ready();
    expect(after.allowed).toEqual([]);
  });

  it('a tap that could not be saved promises nothing beyond this run', async () => {
    const s = start();
    await s.tg.noteOutboundInvite(inviteMessage(own), TOPIC);
    fs.renameSync(topicFile(), `${topicFile()}.away`);
    fs.mkdirSync(topicFile());
    await s.tap(s.sent[0].buttons![0].data);
    expect(s.allowed).toEqual([own.iid]);
    expect(s.answers).toEqual([OWN_AGENT_DONE + OWN_AGENT_NOT_KEPT]);
  });
});

describe('the file editor of the dashboard', () => {
  it('never writes the pairing files, by any name, never shows the invite store, and still saves a file beside them', async () => {
    const app = express();
    app.use(express.json());
    app.use(createFileRoutes({ config: { projectDir: dir, stateDir: path.join(dir, '.instar'), projectName: 't', port: 0 } as never }));
    const save = (p: string) => request(app).post('/api/files/save').set('x-instar-request', '1').send({ path: p, content: '{"entries":[{"ownAgentBy":1}]}' });
    for (const root of ['threadline', '.instar/threadline']) {
      const abs = (name: string) => path.join(dir, root, name);
      fs.mkdirSync(path.join(dir, root), { recursive: true });
      fs.writeFileSync(abs('pairing-topics.json'), '{"entries":[]}');
      fs.writeFileSync(abs('notes.json'), '{}');
      fs.symlinkSync(abs('pairing-topics.json'), abs('alias.json'));
      fs.writeFileSync(abs('trust-profiles.json'), '{"a":1}');
      if (root !== 'threadline') fs.writeFileSync(abs('pairing-invites.json'), '{"invites":[]}'); // the other root has the real store
      const show = (name: string) => request(app).get('/api/files/read').query({ path: `${root}/${name}` });
      const invites = fs.readFileSync(abs('pairing-invites.json'), 'utf8');
      expect((await show('pairing-invites.json')).status).toBe(403);
      expect((await show('trust-profiles.json')).body).toMatchObject({ editable: false });
      for (const name of ['pairing-topics.json', 'alias.json', 'trust-profiles.json', 'pairing-invites.json']) {
        expect((await save(`${root}/${name}`)).status, `${root}/${name}`).toBe(403);
      }
      expect(isNeverEditable(`${root}/Pairing-Topics.json`)).toBe(true); // the same file where case does not count
      expect(fs.readFileSync(abs('pairing-topics.json'), 'utf8')).toBe('{"entries":[]}');
      expect(fs.readFileSync(abs('trust-profiles.json'), 'utf8')).toBe('{"a":1}');
      expect(fs.readFileSync(abs('pairing-invites.json'), 'utf8')).toBe(invites);
      expect((await save(`${root}/notes.json`)).status).toBe(200);
      expect(fs.readFileSync(abs('notes.json'), 'utf8')).toContain('ownAgentBy');
    }
  });
});

describe('a Finish question that waits over a restart', () => {
  beforeEach(() => {
    new PairingTopicStore(dir).set(own.iid, TOPIC, 'inviter', own.exp);
    new PairingInviteStore(dir).markUsed(own.iid, PEER);
  });

  it('is asked once per start, where the invite was made, and its button finishes', async () => {
    const first = start();
    await first.minute();
    expect(first.finishes()).toHaveLength(1);
    expect(first.finishes()[0]).toMatchObject({ topicId: TOPIC, text: expect.stringMatching(/^I restarted.*"Peer".*Finish only if/s) });
    await first.minute();
    expect(first.finishes()).toHaveLength(1);
    const second = start();
    await second.minute();
    expect(second.finishes()).toHaveLength(1);
    await second.tap(first.finishes()[0].buttons![0].data); // the button of the run before
    expect(second.store.list()[0].decision).toBeUndefined();
    await second.tap(second.finishes()[0].buttons![0].data);
    expect(second.store.list()[0].decision).toBe('finished');
  });

  it.each<[string, (s: ReturnType<typeof start>) => void]>([
    ['decided during that minute', (s) => { s.store.markDecided(own.iid, 'rejected'); }],
    ['used by a second agent', (s) => { s.store.recordSecondAccept(own.iid, { fp: 'ef'.repeat(16), owner: 'M', agent: 'Stranger' }); }],
    ['expired', () => { clock = Date.parse(own.exp) + 1; }],
    ['already asked in this run', (s) => { s.events.emit('event', { kind: 'finish-prompt', iid: own.iid, claimedAgent: 'Peer', claimedOwner: '', acceptorFp: PEER.fp, checkCode: 'AAAA' }); }],
  ])('is not asked again when %s', async (_what, change) => {
    const s = start();
    change(s);
    await s.minute();
    expect(s.sent.filter((m) => m.text.startsWith('I restarted'))).toEqual([]);
  });

  it('a tap on it after a second agent used the invite finishes nothing', async () => {
    const s = start();
    await s.minute();
    s.store.recordSecondAccept(own.iid, { fp: 'ef'.repeat(16), owner: 'M', agent: 'Stranger' });
    await s.tap(s.finishes()[0].buttons![0].data);
    expect(s.store.list()[0].decision).toBeUndefined();
  });

  it('waits for Telegram: a failed send is tried again a minute later', async () => {
    let down = true;
    const s = start({ sendFails: () => down });
    await s.minute();
    expect(s.finishes()).toEqual([]);
    down = false;
    await s.minute();
    expect(s.finishes()).toHaveLength(1);
  });
});
