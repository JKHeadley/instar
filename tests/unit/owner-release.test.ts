import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OwnerRelease, type OwnerReleaseDeps } from '../../src/core/ownerRelease.js';
import { ownerMessageReader } from '../../src/core/ownerReleaseMessage.js';
import { ChannelReaders } from '../../src/core/attribution/channelReaders.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// Invented people, entries and messages only.
const OWNER = 71, NOW = Date.parse('2027-03-04T12:00:00Z');
const minutes = (n: number) => NOW + n * 60_000;
const ask = { entry: 'lamp_shop.login', account: 'lamp-shop', part: 'password', conversation: 'telegram:12', message: '340', purpose: 'Order the lamp' };

describe('a saved sign-in of the owner opens only on their own message', () => {
  const dirs: string[] = [];
  let dir: string;
  beforeEach(() => { dir = home(); });
  afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/owner-release.test.ts' }); });
  function home() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'owner-release-')); dirs.push(d); return d; }

  function say(messageId: number, over: Record<string, unknown> = {}, verdict: string | null = 'human', stateDir = dir) {
    const row = { messageId, topicId: 12, text: 'Yes, order it', fromUser: true, timestamp: new Date(minutes(-30)).toISOString(), telegramUserId: OWNER, forwarded: false, provenance: 'user', ...over };
    fs.appendFileSync(path.join(stateDir, 'telegram-messages.jsonl'), JSON.stringify(row) + '\n');
    if (verdict) fs.appendFileSync(path.join(stateDir, 'asp-classifications.jsonl'), JSON.stringify({ ts: row.timestamp, topicId: 12, messageId, classification: verdict, agentId: null,
      topicBound: true, replayChecked: true, reason: 'invented', bodyBytes: 1, bodyHash: createHash('sha256').update(row.text as string, 'utf8').digest('hex') }) + '\n');
  }
  function release(over: Partial<OwnerReleaseDeps> = {}, stateDir = dir) {
    return new OwnerRelease({
      stateDir, now: () => NOW, self: () => 'north', holder: () => 'north', decidesSinceMs: () => null, askHolder: null,
      readMessage: ownerMessageReader({ readLocal: new ChannelReaders({ stateDir }).readLocal, ownerId: () => OWNER }), ...over,
    });
  }
  const log = (stateDir = dir) => fs.readFileSync(path.join(stateDir, 'state', 'owner-releases.jsonl'), 'utf-8');

  it('opens one account for one purpose of one session, each part once, also after a restart', async () => {
    say(340);
    const first = release();
    expect(await first.ask(ask, 'desk')).toEqual({ allowed: true });
    expect(await first.ask({ ...ask, entry: 'lamp_shop_old_name' }, 'desk')).toEqual({ allowed: false, reason: 'already-used' });
    const later = release();
    expect(await later.ask(ask, 'desk')).toEqual({ allowed: false, reason: 'already-used' });
    for (const [over, session] of [[{ account: 'boat-club' }, 'desk'], [{ purpose: 'Read the letters' }, 'desk'], [{}, 'attic']] as const) {
      expect(await later.ask({ ...ask, part: 'factor', ...over }, session)).toEqual({ allowed: false, reason: 'already-used' });
    }
    expect(await later.ask({ ...ask, part: 'factor' }, 'desk')).toEqual({ allowed: true });
    expect(log()).toContain('Order the lamp');
    expect(log()).not.toContain('Yes, order it');
    expect(fs.statSync(path.join(dir, 'state', 'owner-releases.jsonl')).mode & 0o077).toBe(0);
  });

  it('lets only one of two asks at the same moment through', async () => {
    say(340);
    const both = release();
    const answers = await Promise.all([both.ask(ask, 'desk'), both.ask(ask, 'desk')]);
    expect(answers.filter(a => a.allowed)).toHaveLength(1);
  });

  it('refuses every message that is not the owner speaking now', async () => {
    say(341, { telegramUserId: 72 });
    say(342, { forwarded: true });
    say(343, {}, 'agent-verified');
    say(344, {}, null);
    say(345, { fromUser: false });
    say(346, { provenance: 'injected' });
    say(347, { timestamp: new Date(minutes(-24 * 60 - 1)).toISOString() });
    say(348, { timestamp: new Date(minutes(-24 * 60 + 1)).toISOString() });
    say(349, { timestamp: new Date(minutes(5)).toISOString() });
    const reasons: Record<string, unknown> = {};
    for (const message of ['341', '342', '343', '344', '345', '346', '347', '348', '349', '999']) {
      const answer = await release().ask({ ...ask, message }, 'desk');
      reasons[message] = answer.allowed || answer.reason;
    }
    expect(reasons).toEqual({ 341: 'not-the-owner', 342: 'not-the-owner', 343: 'not-the-owner', 344: 'not-the-owner', 345: 'not-the-owner', 346: 'not-the-owner',
      347: 'too-old', 348: true, 349: 'too-old', 999: 'no-such-message' });
    expect(await release().ask({ ...ask, conversation: 'slack:12' }, 'desk')).toEqual({ allowed: false, reason: 'invalid' });
    expect(await release().ask({ ...ask, purpose: 'x' }, 'desk')).toEqual({ allowed: false, reason: 'invalid' });
  });

  it('takes the owner\'s app and nobody else\'s', async () => {
    const event = { role: 'operator', senderRole: 'owner', text: 'Yes', at: new Date(minutes(-5)).toISOString() };
    const answerTo = (row: Record<string, unknown>) => release({ readMessage: ownerMessageReader({ ownerId: () => undefined, readLocal: async () => ({ row: { ...event, ...row, timestamp: event.at }, retainedFrom: null }) }) })
      .ask({ ...ask, conversation: 'app:harbour', message: `e${JSON.stringify(row).length}` }, 'desk');
    expect(await answerTo({})).toEqual({ allowed: true });
    expect(await answerTo({ senderRole: 'team' })).toMatchObject({ allowed: false });
    expect(await answerTo({ senderRole: 'msp', senderPerson: { userId: 'guest' } })).toMatchObject({ allowed: false });
    expect(await answerTo({ role: 'agent', senderRole: undefined })).toMatchObject({ allowed: false });
  });

  it('is decided by one machine, so a second machine cannot use the same message again', async () => {
    const north = dir, south = home();
    say(340); say(340, {}, 'human', south);
    const holder = release();
    const asker = (deps: Partial<OwnerReleaseDeps>) => release({ self: () => 'south', holder: () => 'north', askHolder: async (_id, request, session) => holder.decide(request, { session, machine: 'south' }), ...deps }, south);
    expect(await asker({}).ask(ask, 'desk')).toEqual({ allowed: true });
    expect(await holder.ask(ask, 'desk')).toEqual({ allowed: false, reason: 'already-used' });
    expect(await asker({}).ask({ ...ask, part: 'factor' }, 'desk')).toEqual({ allowed: true });
    expect(fs.existsSync(path.join(south, 'state', 'owner-releases.jsonl'))).toBe(false);
    expect(log(north)).toContain('"machine":"south"');
    // The lead moved here after the message came: this machine cannot know what the other one already allowed.
    expect(await asker({ holder: () => 'south', decidesSinceMs: () => minutes(-10) }).ask(ask, 'desk')).toEqual({ allowed: false, reason: 'before-this-machine' });
    for (const askHolder of [null, async () => { throw new Error('offline'); }, async () => undefined]) {
      expect(await asker({ askHolder }).ask(ask, 'desk')).toEqual({ allowed: false, reason: 'other-machine-unavailable' });
    }
    expect(await release({ holder: () => null }).ask(ask, 'desk')).toEqual({ allowed: false, reason: 'other-machine-unavailable' });
    expect(await release({ holder: () => 'south' }).decide(ask, { session: 'desk', machine: 'south' })).toEqual({ allowed: false, reason: 'other-machine-unavailable' });
  });

  it('stays closed when the use cannot be written down or read, and survives a line that a crash cut off', async () => {
    say(340);
    fs.mkdirSync(path.join(dir, 'state', 'owner-releases.jsonl'), { recursive: true });
    expect(await release().ask(ask, 'desk')).toEqual({ allowed: false, reason: 'record-unavailable' });
    const other = home();
    say(340, {}, 'human', other);
    fs.mkdirSync(path.join(other, 'state'));
    fs.writeFileSync(path.join(other, 'state', 'owner-releases.jsonl'), '{"at":"2027-03-04T11:5');
    expect(await release({}, other).ask(ask, 'desk')).toEqual({ allowed: true });
    expect(await release({}, other).ask(ask, 'desk')).toEqual({ allowed: false, reason: 'already-used' });
    expect(await release({ readMessage: async () => { throw new Error('unreadable'); } }, other).ask({ ...ask, message: '341' }, 'desk')).toEqual({ allowed: false, reason: 'record-unavailable' });
  });
});
