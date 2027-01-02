/**
 * chats-model.js (dashboard-conversations-browser-device.md §4.8, §4.10, Tests: "Unit"): view
 * models, the five origin verdicts, the unread hook, cursor paging, the poll scheduler (budget
 * across several conversations, backoff, 404 fallback, no visible tab → no polls, leader handover),
 * the media type allowlist, and unfinished-send final states with the 23-hour rule.
 */
import { describe, it, expect } from 'vitest';
import * as m from '../../dashboard/console/chats-model.js';

const UUID = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';

describe('conversation refs and the hash', () => {
  it('round-trips opaque source message identities without accepting control characters or truncation', () => {
    expect(m.messageFromQuery('m=event%3Aone%26two')).toBe('event:one&two');
    expect(m.messageFromQuery('m=144556')).toBe('144556');
    for (const value of ['', 'x'.repeat(201), 'line\nfeed', '\u0000']) expect(m.messageFromQuery(`m=${encodeURIComponent(value)}`)).toBeNull();
    expect(m.messageFromQuery('c=telegram%3A7')).toBeNull();
  });
  it('parses and formats each kind, refusing anything else', () => {
    expect(m.parseConversationRef(`app:${UUID}`)).toEqual({ kind: 'app', id: UUID });
    expect(m.parseConversationRef('telegram:134088')).toEqual({ kind: 'telegram', id: '134088' });
    expect(m.parseConversationRef('slack:-42')).toEqual({ kind: 'slack', id: '-42' });
    for (const bad of ['app:not-a-uuid', 'telegram:0', 'telegram:abc', 'slack:x', 'mail:1', '', null]) expect(m.parseConversationRef(bad)).toBeNull();
    expect(m.refFromQuery(`c=${encodeURIComponent(`app:${UUID}`)}`)).toEqual({ kind: 'app', id: UUID });
    // A reference that is there but not whole is told apart from no reference at all.
    for (const bad of [`app:${UUID.slice(0, 30)}`, `app:${UUID}.`, 'telegram:12345)', 'app:', '']) expect(m.damagedConversationLink(`c=${encodeURIComponent(bad)}`), bad).toBe(true);
    for (const fine of ['', 'm=1', `c=${encodeURIComponent(`app:${UUID}`)}`, 'c=telegram%3A12345&m=7']) expect(m.damagedConversationLink(fine), fine).toBe(false);
    expect(m.hashFor({ kind: 'telegram', id: '7' })).toBe('#/work/chats?c=telegram%3A7');
  });
});

describe('the list', () => {
  const body = {
    conversations: [
      { id: UUID, platform: 'app', title: 'Plans', lastActivity: '2026-11-08T10:00:00Z', lastPreview: 'hi', machine: 'm1' },
      { id: 134088, platform: 'telegram', title: 'Instar', lastActivity: '2026-11-08T09:00:00Z', lastPreview: '', unreadCount: 3 },
      { id: -5, platform: 'slack', title: '#general', lastActivity: '2026-11-08T08:00:00Z', lastPreview: 'x', unreadCount: -1 },
      { id: 'junk', platform: 'app' },
      { id: 1, platform: 'mail' },
    ],
    nextCursor: 'abc', pool: { failed: [{ machineId: 'm2', reason: 'deadline' }] },
  };
  it('builds labelled rows, newest first as given, and drops rows it cannot address', () => {
    const rows = m.listRows(body);
    expect(rows.map((r: { key: string }) => r.key)).toEqual([`app:${UUID}`, 'telegram:134088', 'slack:-5']);
    expect(rows.map((r: { kindLabel: string }) => r.kindLabel)).toEqual(['App', 'Telegram', 'Slack']);
  });
  it('uses plain words for missing and synthetic Telegram titles while keeping address keys', () => {
    const rows = m.listRows({ conversations: [
      { id: 134088, platform: 'telegram' },
      { id: 42, platform: 'telegram', title: 'Telegram topic #42' },
      { id: 77, platform: 'telegram', title: '77' },
      { id: 32, platform: 'telegram', title: '  Release planning  ' },
      { id: UUID, platform: 'app', title: '123' },
    ] });
    expect(rows.map(row => [row.key, row.title])).toEqual([
      ['telegram:134088', 'Unnamed conversation'], ['telegram:42', 'Unnamed conversation'],
      ['telegram:77', 'Unnamed conversation'], ['telegram:32', 'Release planning'],
      [`app:${UUID}`, '123'],
    ]);
  });
  it('the unread hook: a non-negative integer count, else null', () => {
    const rows = m.listRows(body);
    expect(rows.map((r: { unread: number | null }) => r.unread)).toEqual([null, 3, null]);
  });
  it('reads the cursor and the machines that did not answer; pages merge without duplicates', () => {
    expect(m.listMeta(body)).toMatchObject({ nextCursor: 'abc', failed: [{ machineId: 'm2' }] });
    const a = m.listRows(body);
    const merged = m.mergeListPages(a, m.listRows({ conversations: [{ id: 134088, platform: 'telegram', title: 'dup' }, { id: 9, platform: 'telegram', title: 'new' }] }));
    expect(merged.map((r: { key: string }) => r.key)).toEqual([`app:${UUID}`, 'telegram:134088', 'slack:-5', 'telegram:9']);
    expect(m.listMeta({}).nextCursor).toBeNull();
  });
  it('titles are 1–80 characters', () => {
    expect(m.validTitle('  ok ')).toBe('ok');
    expect(m.validTitle('')).toBeNull();
    expect(m.validTitle('x'.repeat(81))).toBeNull();
  });
});

it('locates the browser limit on the serving computer, not on the device that is being set up', () => {
  const refusal = { error: 'too-many-browsers', deviceName: 'Pocket' };
  expect(m.setupRefusal(409, refusal)).toBe('The computer serving this page already has the most browsers it allows. Remove one in People > Devices first.');
  expect(m.setupRefusal(400, { error: 'not-secure-address' })).toContain('this computer at localhost');
});

describe('bubbles and the five origin verdicts', () => {
  const op = (extra: object) => ({ eventId: 'e1', messageId: 'msg-1', role: 'operator', text: 'hello', at: '2026-11-08T10:00:00Z', deliveryState: 'delivered', ...extra });
  it('verified: signed; from a browser; this browser; approved on dashboard', () => {
    expect(m.bubble('app', op({ originVerified: 'verified' })).mark.label).toBe('signed');
    expect(m.bubble('app', op({ originVerified: 'verified', originClient: 'browser' })).mark.label).toBe('signed from a browser');
    expect(m.bubble('app', op({ originVerified: 'verified', originClient: 'browser' }), { own: () => true }).mark.label).toBe('signed (this browser)');
    expect(m.bubble('app', op({ originVerified: 'verified', originApprovedVia: 'dashboard-pin' })).mark.label).toBe('signed · approved on dashboard');
  });
  it('redacted, failed, unknown, none', () => {
    expect(m.bubble('app', op({ originVerified: 'redacted' })).mark.label).toBe('signed — an invite or desktop code was removed');
    expect(m.bubble('app', op({ originVerified: 'failed' })).mark).toMatchObject({ label: '⚠ signature does not check out', tone: 'bad' });
    expect(m.bubble('app', op({ originVerified: 'unknown' })).mark.label).toBe('couldn\'t be checked');
    expect(m.bubble('app', op({ originVerified: 'none' })).mark).toBeNull();
  });
  it('sides: operator right, agent left, Slack participants left with their name', () => {
    expect(m.bubble('app', { eventId: 'a', role: 'agent', text: 'x', at: '2026-11-08T10:00:00Z' }).side).toBe('left');
    expect(m.bubble('telegram', { messageId: 5, fromUser: true, text: 'x', timestamp: '2026-11-08T10:00:00Z' }).side).toBe('right');
    expect(m.bubble('telegram', { messageId: 6, fromUser: false, text: 'y', timestamp: '2026-11-08T10:00:00Z' }).side).toBe('left');
    const p = m.bubble('slack', { eventId: 'slack:1', role: 'participant', senderName: 'Dana', text: 'z', at: '2026-11-08T10:00:00Z' });
    expect(p).toMatchObject({ side: 'left', who: 'Dana' });
  });
  it('delivery states, with the refusal detail', () => {
    expect(m.bubble('app', op({ deliveryState: 'refused', deliveryDetail: 'paused' })).delivery.label).toBe('not delivered — paused');
    expect(m.bubble('app', op({ deliveryState: 'unknown' })).delivery.label).toBe('unknown — check the conversation');
    expect(m.bubble('app', op({ deliveryState: 'pending' })).delivery.label).toBe('sending');
  });
  it('events: messages become bubbles, delivery events update the state', () => {
    let list = m.applyEvents([], [{ kind: 'message', eventId: 'op-1', messageId: 'msg-1', role: 'operator', text: 'hi', at: '2026-11-08T10:00:00Z', deliveryState: 'pending' }]);
    expect(list[0].delivery.label).toBe('sending');
    list = m.applyEvents(list, [{ kind: 'delivery', messageId: 'msg-1', state: 'delivered' }, { kind: 'label', title: 'x' }]);
    expect(list).toHaveLength(1);
    expect(list[0].delivery.label).toBe('delivered');
  });
  it('bubbles sort oldest first and de-duplicate', () => {
    const b = m.bubbles('app', [
      { eventId: 'b', role: 'agent', text: '2', at: '2026-11-08T10:01:00Z' },
      { eventId: 'a', role: 'agent', text: '1', at: '2026-11-08T10:00:00Z' },
      { eventId: 'b', role: 'agent', text: '2 again', at: '2026-11-08T10:01:00Z' },
    ]);
    expect(b.map((x: { text: string }) => x.text)).toEqual(['1', '2 again']);
  });
});

describe('media type allowlist', () => {
  it('SVG, HTML, XML, PDF, HEIC and unknown are never viewable', () => {
    for (const t of ['image/svg+xml', 'text/html', 'application/xml', 'text/xml', 'application/pdf', 'image/heic', 'application/x-whatever', '', undefined]) {
      expect(m.blobTypeFor(t)).toBe('application/octet-stream');
    }
  });
  it('the listed types are viewable with their own type', () => {
    for (const t of ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/quicktime', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav']) expect(m.blobTypeFor(t)).toBe(t);
    expect(m.blobTypeFor('IMAGE/PNG; charset=binary')).toBe('image/png');
    expect(m.attachmentView({ sha256: 'a', mediaType: 'image/svg+xml', filename: 'x.svg' }).display).toBe('file');
  });
  it('file limits', () => {
    expect(m.checkFiles([{ name: 'a', size: 10 }], { maxFiles: 10, maxFileBytes: 100, maxMessageBytes: 1000 }).ok).toBe(true);
    expect(m.checkFiles([{ name: 'a', size: 101 }], { maxFiles: 10, maxFileBytes: 100, maxMessageBytes: 1000 }).ok).toBe(false);
    expect(m.checkFiles(Array.from({ length: 11 }, () => ({ name: 'a', size: 1 })), { maxFiles: 10 }).ok).toBe(false);
  });
});

describe('unfinished sends', () => {
  const now = 1_800_000_000_000;
  const id = (ms: number) => `${String(ms)}-3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b`;
  it('retried only under the same device and machine, and under 23 hours', () => {
    const e = { requestId: id(now - 1000), deviceId: 'd1', machineId: 'm1' };
    expect(m.unfinishedAction(e, { deviceId: 'd1', machineId: 'm1', nowMs: now })).toBe('retry');
    expect(m.unfinishedAction(e, { deviceId: 'd2', machineId: 'm1', nowMs: now })).toBe('unknown');
    expect(m.unfinishedAction(e, { deviceId: 'd1', machineId: 'm2', nowMs: now })).toBe('unknown');
    expect(m.unfinishedAction({ ...e, requestId: id(now - 23 * 3600_000 - 1) }, { deviceId: 'd1', machineId: 'm1', nowMs: now })).toBe('unknown');
    expect(m.unfinishedAction({ requestId: 'x' }, { deviceId: 'd1', machineId: 'm1', nowMs: now })).toBe('drop');
  });
  it('final states: a delivery state, 404, 403, 409; 429/5xx/network are retried', () => {
    expect(m.sendOutcome(200, { deliveryState: 'delivered' })).toMatchObject({ final: true, state: 'delivered' });
    expect(m.sendOutcome(200, { deliveryState: 'pending' }).final).toBe(false);
    expect(m.sendOutcome(404, { error: 'unknown-conversation' })).toMatchObject({ final: true, state: 'gone' });
    for (const data of [null, {}, { error: 'not-found' }, { detail: 'unknown-conversation' }]) {
      expect(m.sendOutcome(404, data)).toMatchObject({ final: false, state: 'sending' });
    }
    // Live proof findings: a Telegram send answers `outcome`, and a 503 that names its reason is final.
    expect(m.sendOutcome(200, { ok: true, outcome: 'delivered', eventId: 'op-1', mirrored: true })).toMatchObject({ final: true, state: 'delivered' });
    expect(m.sendOutcome(200, { ok: true, outcome: 'refused' })).toMatchObject({ final: true, state: 'refused' });
    expect(m.sendOutcome(503, { error: 'chat-unavailable', detail: 'This agent has no Telegram owner to speak as.' })).toMatchObject({ final: true, state: 'refused', label: { label: 'not delivered — This agent has no Telegram owner to speak as.' } });
    expect(m.sendOutcome(503, {}).final).toBe(false);
    // The read-only note names the right reason (live proof finding).
    expect(m.telegramReadOnlyNote({ approvalPath: 'telegram', telegramSend: false })).toBe('Sending to Telegram works from the machine serving Telegram.');
    expect(m.telegramReadOnlyNote({ approvalPath: 'dashboard', telegramSend: false })).toMatch(/needs a Telegram owner/);
    expect(m.sendOutcome(403, {}).final).toBe(true);
    expect(m.sendOutcome(409, {}).label.label).toBe('unknown — check the conversation');
    expect(m.sendOutcome(409, { error: 'not-serving' }).label.label).toBe('Sending to Telegram works from the machine serving Telegram');
    for (const s of [429, 500, 503, 0]) expect(m.sendOutcome(s, {}).final).toBe(false);
  });
});

describe('one poller per browser', () => {
  it('the union drops stale announcements, keeps at most 8, and always keeps the focused tab\'s', () => {
    const now = 100_000;
    const anns = Array.from({ length: 10 }, (_, i) => ({ tab: `t${i}`, ref: `telegram:${i + 1}`, at: now - 1000, focusedAt: i * 10 }));
    anns.push({ tab: 'old', ref: 'telegram:99', at: now - 26_000, focusedAt: 1e9 });
    anns.push({ tab: 'f', ref: 'telegram:50', at: now, focusedAt: 0, focused: true } as never);
    const u = m.pollUnion(anns, now);
    expect(u).toHaveLength(8);
    expect(u[0]).toBe('telegram:50');
    expect(u).not.toContain('telegram:99');
    expect(u).not.toContain('telegram:1');
  });

  it('spends one scheduled list repeat, never while hidden or beyond budget', () => {
    const s = m.createScheduler({ budget: 2 });
    s.setConversations([], 0);
    expect(s.repeatList(0, 0)).toBe(false);
    expect(s.repeatList(0, 1000)).toBe(true);
    expect(s.repeatList(0, 1000)).toBe(false);
    expect(s.next(999).task).toBeUndefined();
    expect(s.next(1000, { visible: false }).task).toBeUndefined();
    const first = s.next(1000).task;
    s.start(first, 1000);
    s.finish(first, 1000, { status: 200, listDelay: 1000 });
    expect(s.next(2000).task).toBeUndefined();
    const normal = s.next(31000).task;
    s.start(normal, 31000);
    s.finish(normal, 31000, { status: 200, listDelay: 1000 });
    expect(s.next(32000).task).toBeUndefined();
    expect(s.next(61000).task?.mode).toBe('list');
  });

  it('never more than the budget a minute, never two at once, nothing while hidden', () => {
    const s = m.createScheduler({ budget: 60 });
    let t = 0;
    s.setConversations([1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ ref: `app:${i}`, kind: 'app' })), t);
    expect(s.next(t, { visible: false }).task).toBeUndefined();
    let reads = 0;
    const startTimes: number[] = [];
    while (t < 5 * 60_000) {
      const n = s.next(t);
      if (n.task) {
        s.start(n.task, t); startTimes.push(t); reads++;
        expect(s.next(t).task).toBeUndefined(); // the first is still in flight
        t += 50;
        s.finish(n.task, t, { status: 200 });
      } else t += Math.max(1, Math.min(n.waitMs ?? 100, 1000));
    }
    for (let i = 0; i < startTimes.length; i++) {
      const inMinute = startTimes.filter((x) => x > startTimes[i]! - 60_000 && x <= startTimes[i]!).length;
      expect(inMinute).toBeLessThanOrEqual(60);
    }
    expect(reads).toBeGreaterThan(200); // the budget is actually used, not starved
    // With eight conversations the 4 s interval is stretched to fit.
    expect(s.intervalOf('events|app:1')).toBeGreaterThan(4000);
  });

  it('a 429 doubles the interval up to 30 s, honouring Retry-After; a success halves it back', () => {
    const s = m.createScheduler({ budget: 1000 });
    s.setConversations([{ ref: 'app:1', kind: 'app' }], 0);
    const task = s.tasks().find((x: { mode: string }) => x.mode === 'events');
    for (let i = 0; i < 6; i++) { s.start(task, 0); s.finish(task, 0, { status: 429 }); }
    expect(s.intervalOf('events|app:1')).toBe(30_000);
    s.start(task, 0); s.finish(task, 0, { status: 429, retryAfterMs: 45_000 });
    expect(s.next(40_000).task?.id).not.toBe('events|app:1');
    s.start(task, 50_000); s.finish(task, 50_000, { status: 200 });
    expect(s.intervalOf('events|app:1')).toBe(15_000);
  });

  it('an app conversation whose events answer 404 falls back to the pool page every 15 s, then recovers', () => {
    const s = m.createScheduler();
    s.setConversations([{ ref: 'app:1', kind: 'app' }], 0);
    s.fallBack('app:1', 0);
    expect(s.tasks().map((x: { id: string }) => x.id)).toContain('fallback|app:1');
    expect(s.intervalOf('fallback|app:1')).toBe(15_000);
    s.recover('app:1', 1);
    expect(s.tasks().map((x: { id: string }) => x.id)).toContain('events|app:1');
  });

  it('Telegram and Slack: newest page every 5 s plus a pool read every 30 s', () => {
    const s = m.createScheduler({ budget: 1000 });
    s.setConversations([{ ref: 'telegram:1', kind: 'telegram' }], 0);
    const ids = s.tasks().map((x: { id: string }) => x.id).sort();
    expect(ids).toEqual(['list', 'newest|telegram:1', 'pool|telegram:1']);
    expect(s.intervalOf('newest|telegram:1')).toBe(5000);
    expect(s.intervalOf('pool|telegram:1')).toBe(30_000);
  });

  it('a new leader carries the backoff state on', () => {
    const a = m.createScheduler({ budget: 1000 });
    a.setConversations([{ ref: 'app:1', kind: 'app' }], 0);
    const task = a.tasks().find((x: { mode: string }) => x.mode === 'events');
    a.start(task, 0); a.finish(task, 0, { status: 429 });
    const b = m.createScheduler({ budget: 1000 });
    b.setConversations([{ ref: 'app:1', kind: 'app' }], 0);
    b.restore(a.snapshot());
    expect(b.intervalOf('events|app:1')).toBe(a.intervalOf('events|app:1'));
  });

  it('operator reads spend from the same budget', () => {
    const s = m.createScheduler({ budget: 2 });
    s.setConversations([], 0);
    s.spend(0); s.spend(1);
    expect(s.canSpend(2)).toBe(false);
    expect(s.next(2).waitMs).toBeGreaterThan(0);
    expect(s.canSpend(60_001)).toBe(true);
  });
});

describe('setup words', () => {
  it('names every refusal in plain words', () => {
    expect(m.setupRefusal(409, { error: 'approval-unavailable' })).toBe('Set up this browser from the machine serving Telegram.');
    expect(m.setupRefusal(503, { error: 'browser-devices-off' })).toContain('switched off');
    expect(m.setupRefusal(0, {})).toBe('The agent could not be reached.');
  });
});

describe('approval wording names the private chat', () => {
  it('names the bot and says not a group, and falls back without a name', () => {
    expect(m.approvalWords('telegram', { name: 'Echo Agent', username: 'echo_test_bot' }))
      .toBe('Approve it in your private Telegram chat with Echo Agent (@echo_test_bot), not a group (tap Approve, or type the code here), or on your phone.');
    expect(m.privateChatWords({ name: 'Echo Agent', username: null })).toBe('your private Telegram chat with Echo Agent, not a group');
    expect(m.privateChatWords({ name: 'Echo Agent', username: 'bad name!' })).toBe('your private Telegram chat with Echo Agent, not a group');
    expect(m.approvalWords('telegram')).toBe('Approve it in your private Telegram chat with the agent (tap Approve, or type the code here), or on your phone.');
    expect(m.privateChatWords(null)).toBe('your private Telegram chat with the agent');
  });
  it('owner-phone comes first, with Telegram as a backup only when its copy went out', () => {
    expect(m.approvalWords('owner-phone', { name: 'Echo Agent', username: 'echo_test_bot' }, true))
      .toBe('Approve it on your iPhone: open the Instar app and confirm with Face ID. Or tap Approve in your private Telegram chat with Echo Agent (@echo_test_bot), not a group, which also has a code you can type here.');
    expect(m.approvalWords('owner-phone', null, false)).toBe('Approve it on your iPhone: open the Instar app and confirm with Face ID.');
  });
});

describe('Chief of Staff: pinned row and tree order (chief-of-staff-topic.md §1.4)', () => {
  const body = {
    conversations: [
      { id: 5, platform: 'telegram', title: 'Unfiled', lastActivity: '2030-01-01T00:00:05Z' },
      { id: 4, platform: 'telegram', title: 'Sub', lastActivity: '2030-01-01T00:00:04Z', parentConversationKey: 'telegram:3' },
      { id: 3, platform: 'telegram', title: 'Project', lastActivity: '2030-01-01T00:00:03Z', parentConversationKey: 'telegram:1' },
      { id: 2, platform: 'telegram', title: 'Orphan', lastActivity: '2030-01-01T00:00:02Z', parentConversationKey: 'telegram:999' },
      { id: 1, platform: 'telegram', title: '🧭 Chief of Staff', lastActivity: '2030-01-01T00:00:01Z', parentConversationKey: null },
    ],
    pinned: { id: 1, platform: 'telegram', title: '🧭 Chief of Staff', lastActivity: '2030-01-01T00:00:01Z', parentConversationKey: null },
  };
  it('listPinned reads the pinned row; absent ⇒ null', () => {
    expect(m.listPinned(body)?.key).toBe('telegram:1');
    expect(m.listPinned({ conversations: [] })).toBeNull();
  });
  it('orderWithTree: pinned first, children under parents depth-first, unknown parents stay top-level in place', () => {
    const ordered = m.orderWithTree(m.listRows(body), 'telegram:1');
    expect(ordered.map((r) => [r.key, r.depth])).toEqual([['telegram:1', 0], ['telegram:3', 1], ['telegram:4', 2], ['telegram:5', 0], ['telegram:2', 0]]);
  });
  it('a cycle in the records never loops the view and still shows every row', () => {
    const rows = m.listRows({ conversations: [
      { id: 7, platform: 'telegram', title: 'A', parentConversationKey: 'telegram:8' },
      { id: 8, platform: 'telegram', title: 'B', parentConversationKey: 'telegram:7' },
    ] });
    const ordered = m.orderWithTree(rows, null);
    expect(ordered.map((r) => r.key).sort()).toEqual(['telegram:7', 'telegram:8']);
  });
  it('without the fields (feature off) nothing changes: no parent, no pin, flat order', () => {
    const rows = m.listRows({ conversations: [{ id: 1, platform: 'telegram', title: 'x' }, { id: 2, platform: 'telegram', title: 'y' }] });
    expect(rows.every((r) => r.parent === null)).toBe(true);
    expect(m.orderWithTree(rows, null).map((r) => [r.key, r.depth])).toEqual([['telegram:1', 0], ['telegram:2', 0]]);
  });
});

describe('pinned messages (conversation-pinned-messages)', () => {
  const pins = [
    { messageId: 'msg-2', pinnedAt: '2026-11-09T10:01:00.000Z', pinnedBy: { name: 'Justin', role: 'owner' }, preview: 'second', source: 'app' },
    { messageId: 'msg-1', pinnedAt: '2026-11-09T10:00:00.000Z', pinnedBy: { name: 'Ada', role: 'telegram' }, preview: null, source: 'telegram' },
    { messageId: 'bad id', preview: 'dropped' },
  ];
  it('reads pins from an answer, dropping malformed ones, and null when the answer has none', () => {
    const got = m.pinsFrom({ pins })!;
    expect(got.map((p) => p.messageId)).toEqual(['msg-2', 'msg-1']);
    expect(got[1]).toMatchObject({ who: 'Ada', preview: null, fromTelegram: true });
    expect(m.pinsFrom({ messages: [] })).toBeNull();
  });
  it('the bar shows the pin and "1 of N", and a tap steps to the next, back to the first', () => {
    const got = m.pinsFrom({ pins })!;
    expect(m.pinBarText(got, 0)).toEqual({ label: 'Pinned', count: '1 of 2', preview: 'second', messageId: 'msg-2' });
    expect(m.pinBarText(got, 1)).toMatchObject({ count: '2 of 2', preview: 'Pinned message' });
    expect(m.pinBarText([got[0]], 0)).toMatchObject({ count: '' });
    expect(m.pinBarText([], 0)).toBeNull();
    expect([m.nextPinIndex(0, 2), m.nextPinIndex(1, 2), m.nextPinIndex(0, 0)]).toEqual([1, 0, 0]);
  });
  it('only a real message can be pinned; a Telegram row needs its Telegram id', () => {
    expect(m.pinIdOf('app', { id: 'e1', messageId: 'msg-1' })).toBe('msg-1');
    expect(m.pinIdOf('app', { id: 'local:1', messageId: 'msg-1' })).toBeNull();
    expect(m.pinIdOf('telegram', { id: 'e1', messageId: '9001' })).toBe('9001');
    expect(m.pinIdOf('telegram', { id: 'e1', messageId: null })).toBeNull();
    expect(m.pinIdOf('slack', { id: 'slack:1', messageId: '1793600000.000100' })).toBe('1793600000.000100');
  });
  it('names each pin route and the words an answer leaves', () => {
    expect(m.pinsPathOf({ kind: 'app', id: UUID })).toBe(`/mobile/chat/app/${UUID}/pins`);
    expect(m.pinsPathOf({ kind: 'telegram', id: '42' })).toBe('/mobile/chat/42/pins');
    expect(m.pinsPathOf({ kind: 'slack', id: '-3' })).toBe('/mobile/chat/slack/-3/pins');
    expect(m.pinOutcomeWords({ ok: true, data: { mirror: 'done' } })).toBe('');
    expect(m.pinOutcomeWords({ ok: true, data: { mirror: 'failed', mirrorDetail: 'Telegram did not let the agent pin this message. The pin is kept in the app.' } })).toContain('kept in the app');
    expect(m.pinOutcomeWords({ ok: false, data: { error: 'too-many-pins' } })).toContain('100 pinned messages');
  });
});

describe('conversations pinned to the top of the list (conversation-list-pins)', () => {
  const body = {
    conversations: [
      { id: UUID, platform: 'app', title: 'Plans', lastActivity: '2026-11-14T09:00:00.000Z', lastPreview: 'fresh' },
      { id: 7, platform: 'telegram', title: 'Ops', lastActivity: '2026-11-13T09:00:00.000Z' },
      { id: -5, platform: 'slack', title: 'DM', lastActivity: null, machine: 'm1' },
    ],
    pinnedRows: [
      { id: -5, platform: 'slack', title: 'DM', lastActivity: null, machine: 'm1' },
      { id: UUID, platform: 'app', title: 'Plans', lastActivity: '2026-11-14T08:00:00.000Z', lastPreview: 'older copy' },
    ],
  };
  it('reads pinnedRows in pin order; absent ⇒ null (feature off or a later page)', () => {
    expect(m.listPinnedRows(body)!.map((r: { key: string }) => r.key)).toEqual(['slack:-5', `app:${UUID}`]);
    expect(m.listPinnedRows({ conversations: [] })).toBeNull();
    expect(m.listPinnedRows({ pinnedRows: [] })).toEqual([]);
  });
  it('splits the list: pinned first in pin order, preferring the list\'s own newer copy; the rest keep their order', () => {
    const rows = m.listRows(body);
    const { pinned, rest } = m.splitPinned(rows, m.listPinnedRows(body));
    expect(pinned.map((r: { key: string }) => r.key)).toEqual(['slack:-5', `app:${UUID}`]);
    expect(pinned[1].preview).toBe('fresh');
    expect(rest.map((r: { key: string }) => r.key)).toEqual(['telegram:7']);
    // A pinned row older than the page still leads.
    const older = m.splitPinned(rows.slice(1), m.listPinnedRows(body));
    expect(older.pinned.map((r: { key: string }) => r.key)).toEqual(['slack:-5', `app:${UUID}`]);
    expect(m.splitPinned(rows, null).pinned).toEqual([]);
  });
  it('the pin ref of a row is the canonical one the route takes', () => {
    const rows = m.listRows(body);
    expect(m.listPinRefOf(rows[0])).toBe(`app:${UUID}`);
    expect(m.listPinRefOf(rows[1])).toBe('telegram:7');
    expect(m.listPinRefOf(rows[2])).toBe('slack:m1:-5');
    expect(m.listPinRefOf({ ...rows[2], machine: null })).toBeNull();
  });
  it('plain words for a refused pin', () => {
    expect(m.listPinOutcomeWords({ ok: true, data: {} })).toBeNull();
    expect(m.listPinOutcomeWords({ ok: false, data: { error: 'pin-limit' } })).toContain('50 pinned conversations');
    expect(m.listPinOutcomeWords({ ok: false, data: { error: 'list-pins-off' } })).toContain('turned off');
  });
});

describe('message time (bubble and pin line)', () => {
  // Local-time constructors keep these independent of the machine's time zone.
  const at = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo, d, h, mi).toISOString();
  const nowMs = new Date(2026, 10, 17, 0, 1).getTime(); // Nov 17, 2026, 00:01

  it('shows only the time for a message sent today', () => {
    const text = m.messageTime(at(2026, 10, 17, 0, 0), nowMs, 'en-US');
    expect(text).toMatch(/^12:00\sAM$/);
    expect(text).not.toMatch(/2026|Nov/);
  });

  it('shows day, month, year and time for yesterday at 23:59 when it is now 00:01', () => {
    expect(m.messageTime(at(2026, 10, 16, 23, 59), nowMs, 'en-US')).toMatch(/^Nov 16, 2026,? 11:59\sPM$/);
  });

  it('shows the other year for a message from a previous year', () => {
    expect(m.messageTime(at(2025, 0, 3, 9, 5), nowMs, 'en-US')).toMatch(/^Jan 3, 2025,? 9:05\sAM$/);
  });

  it('returns nothing for a missing or unreadable time', () => {
    expect(m.messageTime('', nowMs)).toBe('');
    expect(m.messageTime('not a date', nowMs)).toBe('');
    expect(m.messageTime(undefined as unknown as string, nowMs)).toBe('');
  });
});

describe('the list grouped by the conversation hierarchy (console-chats-grouped)', () => {
  const effortA = { kind: 'effort', id: 'eff-a' };
  const effortB = { kind: 'effort', id: 'eff-b' };
  const sub = { kind: 'effort', id: 'eff-a-sub' };
  const tg = (topicId: number) => ({ kind: 'conversation', platform: 'telegram', chatId: '-100', topicId });
  const conv = (topicId: number, path: Array<{ ref: unknown; title: string }>) => ({
    ref: tg(topicId), title: `T${topicId}`, kind: 'conversation', role: path.length ? 'worker' : 'unassigned', primaryPath: path,
    visibleChildCount: 0, source: { platform: 'telegram', conversationId: topicId, title: `T${topicId}` },
  });
  const page = (items: unknown[], nextCursor: string | null = null) => ({ items, partial: false, nextCursor });
  const body = { conversations: [
    { id: 1, platform: 'telegram', title: 'Chief of Staff', lastActivity: '2026-11-17T12:00:00Z', unreadCount: 1 },
    { id: 2, platform: 'telegram', title: 'Build', lastActivity: '2026-11-17T11:00:00Z', unreadCount: 2 },
    { id: 3, platform: 'telegram', title: 'Loose', lastActivity: '2026-11-17T10:00:00Z' },
    { id: 4, platform: 'telegram', title: 'Deep', lastActivity: '2026-11-17T09:00:00Z', unreadCount: 3 },
    { id: 5, platform: 'telegram', title: 'Other', lastActivity: '2026-11-17T08:00:00Z' },
  ] };

  it('keeps nested groups independent and counts each reply once even when a path repeats', () => {
    const path = [effortA, sub, effortB, sub].map(ref => ({ ref, title: ref.id }));
    const index = m.hierarchyIndex([page([conv(4, path)])]);
    const rows = [{ key: 'telegram:4', unread: 2 }, { key: 'telegram:8', parent: 'telegram:4', unread: 1 }];
    expect(index?.get('telegram:4')?.path?.map((part: { title: string }) => part.title)).toEqual([sub.id, effortB.id]);
    const [group] = m.nestedMembers(rows, index, 'telegram:8');
    expect(group).toMatchObject({ title: sub.id, count: 2, unread: 3, current: true });
    expect(group.children).toMatchObject([{ title: effortB.id, unread: 3, children: [{ row: rows[0] }, { row: rows[1] }] }]);
    expect(m.groupExpanded(new Map([['x', false]]), 'x', true, true)).toBe(false);
    expect(m.groupExpanded(new Map(), 'y', true, false)).toBe(true);
  });

  it('indexes each conversation under its TOP-LEVEL effort, across pages; nested efforts roll up', () => {
    const index = m.hierarchyIndex([
      page([conv(2, [{ ref: effortA, title: 'App work' }]), { ref: effortA, title: 'App work', kind: 'effort', role: 'effort', primaryPath: [], visibleChildCount: 2 }], 'next'),
      page([conv(4, [{ ref: effortA, title: 'App work' }, { ref: sub, title: 'Sub' }]), conv(5, [{ ref: effortB, title: '  ' }]), conv(3, [])]),
    ])!;
    expect(index.get('telegram:2')?.title).toBe('App work');
    expect(index.get('telegram:4')?.key).toEqual(index.get('telegram:2')?.key);
    expect(index.get('telegram:5')?.title).toBe('Untitled group');
    expect(index.has('telegram:3')).toBe(false);
  });

  it('a malformed or missing hierarchy reads as none (the list stays flat)', () => {
    expect(m.hierarchyIndex([])).toBeNull();
    expect(m.hierarchyIndex([{ items: 'x', partial: false }])).toBeNull();
    expect(m.hierarchyIndex([page([{ ref: { kind: 'bogus' }, title: 'x' }])])).toBeNull();
  });

  it('groupRows: Chief of Staff leads alone, one group per effort with count and unread, the rest "Not in a group yet"', () => {
    const index = m.hierarchyIndex([page([conv(2, [{ ref: effortA, title: 'App work' }]), conv(4, [{ ref: effortA, title: 'App work' }]), conv(5, [{ ref: effortB, title: 'Windows' }])])]);
    const g = m.groupRows(m.listRows(body), index, 'telegram:1');
    expect(g.lead?.key).toBe('telegram:1');
    expect(g.groups.map((x: { title: string; count: number; unread: number }) => [x.title, x.count, x.unread])).toEqual([['App work', 2, 5], ['Windows', 1, 0]]);
    expect(g.groups[0].rows.map((r: { key: string; depth: number }) => [r.key, r.depth])).toEqual([['telegram:2', 1], ['telegram:4', 1]]);
    expect(g.groups[0].lastActivity).toBe('2026-11-17T11:00:00Z');
    expect(g.ungrouped.map((r: { key: string }) => r.key)).toEqual(['telegram:3']);
    expect(m.groupCountWords(1)).toBe('1 conversation');
    expect(m.groupCountWords(2)).toBe('2 conversations');
  });

  it('the remembered view: only "all" means all; anything else is grouped', () => {
    expect(m.listViewFrom('all')).toBe('all');
    for (const v of ['grouped', null, '', 'x']) expect(m.listViewFrom(v)).toBe('grouped');
  });
});

describe('which groups are tracked projects (console-chats-grouped)', () => {
  const effA = { kind: 'effort', id: 'eff-a' };
  const effB = { kind: 'effort', id: 'eff-b' };
  const tgRef = (topicId: number) => ({ kind: 'conversation', platform: 'telegram', chatId: '-100', topicId });
  const conv = (topicId: number, path: Array<{ ref: unknown; title: string }>) => ({
    ref: tgRef(topicId), title: `T${topicId}`, kind: 'conversation', role: 'worker', primaryPath: path, visibleChildCount: 0,
    source: { platform: 'telegram', conversationId: topicId, title: `T${topicId}` },
  });
  const effort = (ref: unknown, title: string, frontDoor?: unknown) => ({ ref, title, kind: 'effort', role: 'effort', primaryPath: [], visibleChildCount: 1, metadata: frontDoor ? { frontDoor } : {} });
  const pages = [{ partial: false, nextCursor: null, items: [
    conv(20, [{ ref: effA, title: 'Apps' }]), conv(21, [{ ref: effA, title: 'Apps' }, { ref: { kind: 'effort', id: 'sub' }, title: 'Sub' }]),
    effort(effA, 'Apps', tgRef(21)), conv(30, [{ ref: effB, title: 'Misc' }]), effort(effB, 'Misc'),
  ] }];

  it('effortMembers lists every conversation under each top-level effort, front door first, nested ones included', () => {
    const members = m.effortMembers(pages)!;
    const keyA = [...members.keys()].find((k) => members.get(k)!.includes('telegram:20'))!;
    expect(members.get(keyA)).toEqual(['telegram:21', 'telegram:20']);
    expect([...members.values()]).toContainEqual(['telegram:30']);
    expect(m.effortMembers([{ items: 'x', partial: false }])).toBeNull();
  });

  it('uses the reported status, including quiet and unconfirmed projects, and never guesses progress', () => {
    for (const [state, label] of [['moving', 'Waiting on us until Friday'], ['quiet', 'Quiet since Monday'],
      ['claims-done', "Says it's done, not confirmed yet"], ['moving', 'Complete by measurement · Open']]) {
      expect(m.projectStatusOf({ state, stateWords: label })).toEqual({ label, tone: 'quiet' });
    }
    expect(m.projectStatusOf({ state: 'moving', stateWords: 'Moving' })).toEqual({ label: 'Moving', tone: 'ok' });
    for (const state of ['unknown', 'moving', 'done', 'claims-done', 'toString', '']) {
      expect(m.projectStatusOf({ state, stateWords: ' ' })).toEqual({ label: 'Unknown', tone: 'quiet' });
    }
  });

  it('retains explicit warnings and pauses on older servers', () => {
    const chip = (p: object) => m.projectStatusOf(p)?.label ?? null;
    for (const w of ['stalled', 'stopped-retrying', 'stuck']) expect(chip({ state: w })).toBe('Stuck');
    for (const w of ['waiting-on-you', 'waiting-on-user']) expect(chip({ lastVerdict: w })).toBe('Needs you');
    expect(chip({ state: 'drifting' })).toBe('Drifting');
    expect(chip({ state: 'paused' })).toBe('Paused');
    expect(chip({ state: 'moving', pausedBy: 'owner' })).toBe('Paused');
  });

  it('projectsForGroups: a group is a project when ANY conversation under it is tracked (front door first); a failed read leaves all plain', () => {
    const members = m.effortMembers(pages)!;
    const tracked = m.trackedProjects({ projects: [
      { key: 'telegram:20', conversationKey: 'telegram:20', title: 'Worker project', state: 'stalled' },
      { key: 'telegram:21', title: 'Front door project', state: 'waiting-on-you' },
    ] })!;
    const byGroup = m.projectsForGroups(members, tracked);
    expect(byGroup.size).toBe(1);
    const p = [...byGroup.values()][0];
    expect(p.title).toBe('Front door project');
    expect(p.status.label).toBe('Needs you');
    expect(p.href).toBe('#/work/board?project=telegram%3A21');
    expect(m.projectsForGroups(members, m.trackedProjects(null)).size).toBe(0);
    expect(m.projectsForGroups(null, tracked).size).toBe(0);
    // A bare app id is an app conversation key.
    const app = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';
    expect(m.trackedProjects({ projects: [{ key: app, state: 'moving' }] })!.has(`app:${app}`)).toBe(true);
  });
});

describe('messagePieces: inline markdown in a message (console-chat-markdown)', () => {
  const plain = (text: string) => ({ text, bold: false, italic: false, code: false, strike: false, url: null });
  it('text with no markers comes back unchanged, line breaks and list dashes as typed', () => {
    expect(m.messagePieces('hello there')).toEqual([plain('hello there')]);
    expect(m.messagePieces('Plan:\n- one\n- two')).toEqual([plain('Plan:\n- one\n- two')]);
    expect(m.messagePieces('')).toEqual([]);
  });
  it('bold, italic, code and strike', () => {
    expect(m.messagePieces('**Build things.** now')).toEqual([{ ...plain('Build things.'), bold: true }, plain(' now')]);
    expect(m.messagePieces('__b__')).toEqual([{ ...plain('b'), bold: true }]);
    expect(m.messagePieces('an *idea* and _another_')).toEqual([plain('an '), { ...plain('idea'), italic: true }, plain(' and '), { ...plain('another'), italic: true }]);
    expect(m.messagePieces('run `npm **test**`')).toEqual([plain('run '), { ...plain('npm **test**'), code: true }]);
    expect(m.messagePieces('~~gone~~')).toEqual([{ ...plain('gone'), strike: true }]);
  });
  it('***x*** is bold and italic', () => {
    expect(m.messagePieces('***both***')).toEqual([{ ...plain('both'), bold: true, italic: true }]);
  });
  it('my_file_name is not italic; an unmatched marker stays literal', () => {
    expect(m.messagePieces('open my_file_name.txt')).toEqual([plain('open my_file_name.txt')]);
    expect(m.messagePieces('2 * 3 = 6')).toEqual([plain('2 * 3 = 6')]);
    expect(m.messagePieces('**not closed')).toEqual([plain('**not closed')]);
    expect(m.messagePieces('a `tick')).toEqual([plain('a `tick')]);
  });
  it('web links become links; javascript: and data: stay as the typed text', () => {
    expect(m.messagePieces('see [docs](https://example.com/x)')).toEqual([plain('see '), { ...plain('docs'), url: 'https://example.com/x' }]);
    expect(m.messagePieces('[x](javascript:alert(1))')).toEqual([plain('[x](javascript:alert(1))')]);
    expect(m.messagePieces('[x](data:text/html,hi)')).toEqual([plain('[x](data:text/html,hi)')]);
    expect(m.safeMessageUrl('http://a.b')).toBe('http://a.b');
    expect(m.safeMessageUrl('JavaScript:alert(1)')).toBeNull();
  });

  it('grouped sections (iPhone parity, Justin 2026-11-18): Projects apart from Groups, no empty groups, project names without "Project:"', () => {
    // The prefix rule: only "Project" + a separator; "Projector…" stays whole; nothing left → unchanged.
    expect(m.stripProjectPrefix('Project: Instar topic management')).toBe('Instar topic management');
    expect(m.stripProjectPrefix('Project \u2013 Windows app')).toBe('Windows app');
    expect(m.stripProjectPrefix('Project - Mac app')).toBe('Mac app');
    expect(m.stripProjectPrefix('project:lowercase')).toBe('lowercase');
    expect(m.stripProjectPrefix('Project \u2014 Em dash')).toBe('Em dash');
    expect(m.stripProjectPrefix('Projector setup')).toBe('Projector setup');
    expect(m.stripProjectPrefix('Projects: plural')).toBe('Projects: plural');
    expect(m.stripProjectPrefix('Project:')).toBe('Project:');
    expect(m.stripProjectPrefix('My Project: x')).toBe('My Project: x');
    // Display title: the tracked project's own title first; else the group title stripped; plain groups untouched.
    expect(m.groupDisplayTitle({ title: 'Project: Old name' }, { key: 'telegram:9', title: 'Real project' })).toBe('Real project');
    expect(m.groupDisplayTitle({ title: 'Project: Old name' }, { key: 'telegram:9', title: 'Project: Real' })).toBe('Real');
    expect(m.groupDisplayTitle({ title: 'Project: Old name' }, { key: 'telegram:9', title: '' })).toBe('Old name');
    expect(m.groupDisplayTitle({ title: 'Project \u2013 Old' }, { key: 'telegram:9', title: 'telegram:9' })).toBe('Old');
    expect(m.groupDisplayTitle({ title: 'Projector setup' }, { key: 'k', title: '' })).toBe('Projector setup');
    expect(m.groupDisplayTitle({ title: 'Project: Plain group' }, null)).toBe('Project: Plain group');
    // Sections: order kept within each, empty groups dropped.
    const projects = new Map([['e1', { key: 'telegram:9', title: 'Tracked', status: { label: 'Moving', tone: 'ok' }, href: '#x' }]]);
    const groups = [
      { key: 'e0', title: 'Plain A', rows: [{}], count: 1, unread: 0 },
      { key: 'e1', title: 'Project: Tracked group', rows: [{}, {}], count: 2, unread: 0 },
      { key: 'e2', title: 'Untitled group', rows: [], count: 0, unread: 0 },
      { key: 'e3', title: 'Plain B', rows: [{}], count: 1, unread: 0 },
    ];
    const s = m.groupSections(groups, projects);
    expect(s.projects.map((g: any) => [g.key, g.displayTitle, g.project.status.label])).toEqual([['e1', 'Tracked', 'Moving']]);
    expect(s.groups.map((g: any) => [g.key, g.displayTitle, g.project])).toEqual([['e0', 'Plain A', null], ['e3', 'Plain B', null]]);
    // An empty project group is hidden too; no projects map → every group is plain.
    expect(m.groupSections([{ ...groups[1], rows: [], count: 0 }], projects)).toEqual({ projects: [], groups: [] });
    expect(m.groupSections(groups, null).projects).toEqual([]);
    expect(m.groupSections(null, projects)).toEqual({ projects: [], groups: [] });
  });
});

describe('quick-page payload diff (telegram-slack-change-feed)', () => {
  const h = (n: number) => n.toString(16).padStart(64, '0');
  const page = (hashes: string[], messages: unknown[]) => ({ messages, changeFeed: { rowHashes: hashes } });

  it('keeps late and future timestamps, and replaces the full row when delivery or origin changes', () => {
    const future = { messageId: 1, timestamp: '2099-01-01T00:00:00Z', text: 'future clock' };
    const pending = { messageId: 'app-2', timestamp: '2026-11-22T00:00:00Z', text: 'hello', deliveryState: 'pending' };
    const first = m.rebuildQuickPage(null, page([h(1), h(2)], [future, pending]));
    const late = { messageId: 3, timestamp: '2020-01-01T00:00:00Z', text: 'arrived late' };
    const delivered = { ...pending, deliveryState: 'delivered', originVerified: 'verified' };
    const next = m.rebuildQuickPage(first.cache, page([h(1), h(4), h(3)], [delivered, late]));
    expect(next.data.messages).toEqual([future, delivered, late]);
    expect([...next.cache.rows.values()]).toEqual(next.data.messages);
    expect(next.cache.hashes).toEqual([h(1), h(4), h(3)]);
  });

  it('an empty network delta becomes a full broadcast page for a new tab, reopened chat and new leader', () => {
    const rows = [{ messageId: 1, text: 'one' }, { messageId: 2, text: 'two' }];
    const original = m.rebuildQuickPage(null, page([h(1), h(2)], rows));
    const broadcast = m.rebuildQuickPage(original.cache, page([h(1), h(2)], []));
    expect(broadcast.data.messages).toEqual(rows);
    const newTab = m.rebuildQuickPage(null, structuredClone(broadcast.data));
    expect(newTab.data.messages).toEqual(rows);
    expect(newTab.cache.hashes).toEqual([h(1), h(2)]);
    const newLeader = m.rebuildQuickPage(newTab.cache, page([h(1), h(2)], []));
    expect(newLeader.data.messages).toEqual(rows);
    expect(m.rebuildQuickPage(null, newLeader.data).data.messages).toEqual(rows);
  });

  it('drops departed hashes and learns each new hash only alongside its actual row', () => {
    const old = m.rebuildQuickPage(null, page([h(1), h(2)], [{ messageId: 1 }, { messageId: 2 }]));
    const next = m.rebuildQuickPage(old.cache, page([h(2), h(3)], [{ messageId: 3 }]));
    expect(next.cache.hashes).toEqual([h(2), h(3)]);
    expect(next.cache.rows.has(h(1))).toBe(false);
    expect(next.data.messages).toEqual([{ messageId: 2 }, { messageId: 3 }]);
  });

  it('rejects missing/extra delta rows and malformed hash metadata instead of inheriting unseen hashes', () => {
    for (const data of [page([h(1)], []), page([], [{ messageId: 1 }]), page(['bad'], [{}]), page(Array.from({ length: 101 }, (_, i) => h(i)), Array.from({ length: 101 }, () => ({}))), { messages: [], changeFeed: {} }]) {
      expect(m.rebuildQuickPage(null, data)).toEqual({ data: null, cache: null });
    }
    expect(m.rebuildQuickPage(null, page([h(1)], [null]))).toEqual({ data: null, cache: null });
  });

  it('retains repeated identical rows and their positions when the next delta is empty', () => {
    const row = { messageId: 1, text: 'retried log row' };
    const initial = m.rebuildQuickPage(null, page([h(1), h(1)], [row, { ...row }]));
    expect(initial.data.messages).toEqual([row, row]);
    expect(initial.cache.hashes).toEqual([h(1), h(1)]);
    const unchanged = m.rebuildQuickPage(initial.cache, page([h(1), h(1)], []));
    expect(unchanged.data.messages).toEqual([row, row]);
    expect(m.rebuildQuickPage(null, unchanged.data).data.messages).toEqual([row, row]);
  });

  it('older agents return plain full pages and never create a hash baseline', () => {
    const data = { messages: [{ messageId: 1, text: 'legacy' }] };
    const previous = m.rebuildQuickPage(null, page([h(1)], [{}])).cache;
    expect(m.rebuildQuickPage(previous, data)).toEqual({ data, cache: null });
  });
});

describe('agent message origin line', () => {
  it('uses the server line only for recorded, visible agent messages', () => {
    const origin = { recorded: true, display: { enabled: true, machine: true, harness: true, model: true }, line: 'echo · Mama PC · Codex · gpt-6.2-sol' };
    expect(m.bubble('telegram', { messageId: 9000, fromUser: false, origin })?.originLine).toBe(origin.line);
    expect(m.bubble('telegram', { messageId: 9000, fromUser: true, origin })?.originLine).toBeNull();
    const row = { eventId: 'sample', role: 'agent', origin };
    expect(m.bubble('app', row)?.originLine).toBe(origin.line);
    expect(m.bubble('app', { ...row, role: 'operator' })?.originLine).toBeNull();
    expect(m.bubble('slack', { ...row, role: 'participant' })?.originLine).toBeNull();
    for (const hidden of [{ ...origin, line: '' }, { ...origin, display: { enabled: false } }, { ...origin, recorded: null }]) {
      expect(m.bubble('app', { ...row, origin: hidden })?.originLine).toBeNull();
    }
  });

  it('keeps a pool attribution after a local miss and clears it when display switches change', () => {
    const display = { enabled: true, machine: true, harness: true, model: true };
    const origin = { recorded: true, display, line: 'echo · Studio' };
    const row = { messageId: 9000, fromUser: false };
    const pool = m.bubble('telegram', { ...row, origin })!;
    const miss = { recorded: null, reason: 'other-machine', display, line: '' };
    const local = m.bubble('telegram', { ...row, origin: miss })!;
    expect(m.mergeBubbles([pool], [local])[0].originLine).toBe(origin.line);
    const newer = m.bubble('telegram', {
      ...row, messageId: 9001, origin: { ...miss, display: { ...display, model: false } },
    })!;
    expect(m.mergeBubbles([pool], [newer]).find(bubble => bubble.id === pool.id)?.originLine).toBeNull();
    const malformed = m.bubble('telegram', { ...row, origin: { ...origin, line: 'echo\u202eStudio' } })!;
    expect(malformed.originLine).toBeNull();
  });
});

describe('signed attachment browse pages', () => {
  const attachment = {
    attachmentId: 'a'.repeat(64), index: 2, kind: 'photo', filename: 'photo.jpg',
    size: 658, mediaType: 'image/jpeg', openToken: 'b'.repeat(80),
  };
  const row = { eventId: 'event-1', messageId: 'message-1', at: '2026-11-24T17:00:00Z', attachments: [attachment] };
  const body = { v: 1, kind: 'photo', scope: 'local', coverage: 'incomplete', rows: [row], nextCursor: 'cursor', replicaBinding: 'c'.repeat(80), attachmentContext: 'x'.repeat(43) };

  it('accepts exact signed page metadata, including sparse continuation and tokens', () => {
    expect(m.readAttachmentBrowsePage(body, 'photo')).toEqual(body);
    expect(m.readAttachmentBrowsePage({ ...body, rows: [] }, 'photo')?.nextCursor).toBe('cursor');
  });

  it('rejects the entire page if its scope, version, binding or any row is wrong', () => {
    for (const invalid of [
      { ...body, v: 2 }, { ...body, scope: 'pool' }, { ...body, replicaBinding: null },
      { ...body, nextCursor: ['cursor'] }, { ...body, rows: [row, row] },
      { ...body, rows: [row, { ...row, messageId: 'other', attachments: [{ ...attachment, openToken: null }] }] },
      { ...body, rows: [{ ...row, attachments: [{ ...attachment, sha256: 'private' }] }] },
    ]) expect(m.readAttachmentBrowsePage(invalid, 'photo')).toBeNull();
    expect(m.readAttachmentBrowsePage(body, 'video')).toBeNull();
  });
});

it('does not let an older history response overwrite a newer reaction revision', () => {
  const make = (emoji: string, revision: number) => m.bubble('app', { eventId: 'event', role: 'agent', text: 'Message',
    at: '2026-11-08T10:00:00Z', reaction: { own: { emoji, revision } },
  });
  expect(m.mergeBubbles([make('👍', 4)], [make('❤️', 3)])[0].reaction).toEqual({ emoji: '👍', revision: 4 });
});

describe('agent work in the conversation list', () => {
  it('ignores saved unread counts and old proof from a waiting machine', () => {
    const rowsAt = '2026-12-01T12:01:00.000Z';
    const old = { platform: 'telegram', id: 7, machine: 'slow', unreadCount: 3, hasUnread: true,
      readUpTo: { id: 'early', atMs: 123 }, importKind: 'test', agentWorkOnly: true };
    const body = { conversations: [old, { ...old, id: 8, machine: 'fast' }],
      pool: { waiting: [{ machineId: 'slow', state: 'answering', rowsAt }] } };
    const [saved, live] = m.listRows(body);
    expect(saved).toMatchObject({ remembered: true, rowsAt: Date.parse(rowsAt), unread: null });
    expect(saved.wasUnread).toBe(true);
    expect(saved.readUpTo).toBeUndefined();
    expect(saved.importKind).toBeUndefined();
    expect(saved.agentWorkOnly).toBeUndefined();
    // The server checks the quiet flag afresh, even on a saved row. Unread always wins.
    const quiet = { platform: 'telegram', id: 9, machine: 'slow', quietAgentChat: true, unreadCount: 0 };
    const [idle, unread] = m.listRows({ ...body, conversations: [quiet, { ...quiet, id: 10, hasUnread: true }] });
    expect(idle).toMatchObject({ remembered: true, quietAgentChat: true });
    expect(idle.wasUnread).toBeUndefined();
    expect(unread.wasUnread).toBe(true);
    expect(unread.remembered).toBe(true);
    expect(unread.quietAgentChat).toBeUndefined();
    expect(live.unread).toBe(3);
    expect(live.remembered).toBeUndefined();
    expect(m.listPinnedRows({ ...body, pinnedRows: [old] })?.[0].remembered).toBe(true);
    expect(m.listRows({ ...body, pool: { waiting: [{ machineId: 'slow', rowsAt: 'not a time' }] } })[0].rowsAt).toBeNull();
    expect(m.listRows({ conversations: [old] })[0].unread).toBe(3);
  });

  it('requires the exact delegated leaf and a complete agent history, never a title or a child role alone', () => {
    const app = { kind: 'conversation', platform: 'app', conversationKey: UUID };
    const node = { ref: app, kind: 'conversation', title: 'Trail', role: 'worker', placedBy: 'delegation',
      source: { platform: 'app', conversationId: UUID }, visibleChildCount: 0, primaryPath: [] };
    const page = { partial: false, items: [node], nextCursor: null };
    const key = 'app:' + UUID;
    const [row] = m.listRows({ conversations: [{ id: UUID, platform: 'app', title: 'Trail', agentWorkOnly: true }] });
    expect(row.agentWorkOnly).toBe(true);
    expect(m.delegatedWorkers([page]).has(key)).toBe(true);
    const tree = m.projectChatTree([row], { complete: true, projects: [] }, null, null, 'recent', '');
    const split = (workers = m.delegatedWorkers([page]), pins: string[] = [], open = '') =>
      m.agentWorkRows([row], tree, new Set(pins), workers, [], open, null, null);
    expect(split()).toEqual([row]);
    expect(split(new Set<string>())).toEqual([]);
    expect(split(undefined, [key])).toEqual([]);
    expect(split(undefined, [], key)).toEqual([]);
    for (const item of [{ ...node, placedBy: 'owner' }, { ...node, visibleChildCount: 1 }, { ...node, role: 'front-door' },
      { ...node, ref: { ...app, conversationKey: UUID.replace(/^3/, '7') } }]) {
      expect(m.delegatedWorkers([{ ...page, items: [item] }]).has(key)).toBe(false);
    }
    for (const gap of [{ partial: true }, { nextCursor: 'more' }, { items: [node, node] }]) {
      expect(m.delegatedWorkers([{ ...page, ...gap }]).has(key)).toBe(false);
    }
    expect(m.mergeListPages([row], [{ ...row, agentWorkOnly: undefined }])[0].agentWorkOnly).toBeFalsy();
  });

  it('places a grandchild by a visible project marker before its parent arrives and respects a real placement', () => {
    const data = { complete: true, projects: [3, 4].map(id => ({ conversationKey: 'telegram:' + id, title: 'Park ' + id })) };
    const child = { platform: 'telegram', id: 6, parentConversationKey: 'telegram:5', projectConversationKey: 'telegram:3' };
    const tree = (conversations: unknown[], graph: Map<string, { key: string; title: string }> | null = null) =>
      m.projectChatTree(m.listRows({ conversations }), data, graph, null, 'recent', '');
    const early = tree([{ ...child, importKind: 'helper', agentWorkOnly: true }]);
    expect(m.agentWorkRows(early.visible, early, new Set(), null, [], '', null, null)).toEqual([]);
    expect(early.index.get('telegram:6')).toEqual(early.index.get('telegram:3'));
    expect(early.byKey.has('telegram:5')).toBe(false);
    for (const id of [3, 4]) {
      const full = tree([child, { platform: 'telegram', id: 5, parentConversationKey: 'telegram:' + id }]);
      expect(full.index.get('telegram:6')).toEqual(full.index.get('telegram:' + id));
    }
    const owner = { key: 'chosen', title: 'My group' };
    expect(tree([child], new Map([['telegram:6', owner]])).index.get('telegram:6')).toEqual(owner);
    expect(tree([{ ...child, projectConversationKey: 'telegram:99' }]).index.has('telegram:6')).toBe(false);
  });

  it('folds reviewed loose chats without the graph and drops conflicting evidence across pages', () => {
    const app = { platform: 'app', id: UUID, importKind: 'helper', agentWorkOnly: true };
    const topic = { platform: 'telegram', id: 7, importKind: 'old' };
    const rows = (...conversations: unknown[]) => m.listRows({ conversations });
    const fold = (list: ReturnType<typeof rows>) => m.agentWorkRows(list,
      m.projectChatTree(list, { complete: true, projects: [] }, null, null, 'recent', ''), new Set(), null, [], '', null, null);
    for (const importKind of ['helper', 'handoff', 'test', 'old'])
      expect(fold(rows({ ...topic, importKind }, app))).toHaveLength(2);
    for (const change of [{ importKind: 'project' }, { importKind: 'unknown' }, { ownerPerson: true },
      { agentWorkHuman: true }, { projectConversationKey: 'telegram:3' }, { unreadMore: true }])
      expect(fold(rows({ ...topic, ...change }))).toEqual([]);
    expect(fold(rows({ ...app, agentWorkOnly: false }))).toEqual([]);
    const marked = rows(topic, app);
    const tree = m.projectChatTree(marked, { complete: true, projects: [] }, null, null, 'recent', '');
    const question = [{ chat: '#/work/chats?c=telegram%3A7', target: '' }];
    expect(m.agentWorkRows(marked, tree, new Set(['app:' + UUID]), null, question, '', null, null)).toEqual([]);
    expect(m.agentWorkRows(marked, tree, new Set(), null, question, 'app:' + UUID, null, null)).toEqual([]);
    expect(fold(m.mergeListPages(rows(topic), rows({ ...topic, importKind: undefined })))).toEqual([]);
    expect(fold(m.mergeListPages(rows(app), rows({ ...app, lastActivity: '2026-12-01T00:00:00Z' })))).toEqual([]);
  });

  it('folds only an explicit quiet hint, never turning it into proof or overriding a visible placement', () => {
    const topic = { id: 7, platform: 'telegram', quietAgentChat: true };
    const app = { id: UUID, platform: 'app', quietAgentChat: true };
    const rows = (...conversations: unknown[]) => m.listRows({ conversations });
    const fold = (list: ReturnType<typeof rows>, projects: unknown[] = []) => m.agentWorkRows(list,
      m.projectChatTree(list, { complete: true, projects }, null, null, 'recent', ''), new Set(), null, [], '', null, null);
    const candidates = rows(topic, app, { ...topic, platform: 'slack', id: '48' });
    expect(fold(candidates)).toEqual([candidates[0]]);
    const family = rows({ ...topic, parentConversationKey: 'telegram:6' }, { id: 6, platform: 'telegram' });
    expect(fold(family)).toEqual([family[0]]);
    expect(fold(family, [{ conversationKey: 'telegram:6', title: 'Park' }])).toEqual([]);
    const tree = m.projectChatTree(candidates, { complete: true, projects: [] }, null, null, 'recent', '');
    expect(m.agentWorkRows(candidates, tree, new Set(), null, [], 'telegram:7', null, null)).toEqual([]);
    for (const row of candidates) expect(row.agentWorkOnly).toBeUndefined();
    for (const change of [{ quietAgentChat: undefined }, { quietAgentChat: 'true' }, { quietAgentChat: false },
      { agentWorkHuman: true }, { ownerPerson: true }, { hasUnread: true }, { unreadMore: true },
      { unreadCount: 1, importKind: 'old', agentWorkOnly: true }, { projectConversationKey: 'telegram:3' }]) {
      const other = rows({ ...topic, ...change });
      expect(fold(other)).toEqual([]);
      expect(fold(m.mergeListPages(rows(topic), other))).toEqual([]);
      expect(fold(m.mergeListPages(other, rows(topic)))).toEqual([]);
    }
    expect(fold(rows(topic), [{ conversationKey: 'telegram:7', title: 'Park' }])).toEqual([]);
    expect(fold(m.mergeListPages(rows(topic), rows({ ...topic, lastActivity: '2026-12-01T00:00:00Z' })))).toEqual([]);
    expect(fold(rows({ ...topic, quietAgentChat: undefined, agentWorkOnly: true }))).toHaveLength(1);
  });

  it('keeps an unknown parent unknown even if a project mentions the same card', () => {
    const [row] = m.listRows({ conversations: [{ id: UUID, platform: 'app', title: 'Trail', hierarchyState: 'unplaced' }] });
    const tree = m.projectChatTree([row], { complete: true, projects: [
      { conversationKey: 'telegram:35', title: 'Park', cards: [{ id: 'trail', conversationKey: UUID }] },
    ] }, null, null, 'name', '');
    expect(tree.byKey.get(row.key).parent).toBeNull();
    expect(tree.byKey.get(row.key).parentUnknown).toBe(true);
  });
});

describe('conversation inbox', () => {
  it('counts a remote working chat once with an open agent card and ages it out after five minutes', () => {
    const key = 'telegram:73';
    const data = { complete: true, projects: [{ conversationKey: key, title: 'Hill', chatActivity: null, cards: [{ lane: 'with-agent' }] }] };
    const at = Date.parse('2026-12-01T09:00:00Z');
    const times = new Map([[key, at]]);
    expect(m.inboxSections([], data, null, null, times, new Map(), at + 299999).working.map(r => r.key)).toEqual([key]);
    expect(m.inboxSections([], data, null, null, times, new Map(), at + 300000).working).toEqual([]);
  });

  it('keeps a live owner question out of both folded sections even with an older moving verdict', () => {
    const key = 'telegram:73';
    const data = { complete: true, projects: [{ conversationKey: key, title: 'Hill', chatActivity: 'working' }] };
    const result = m.inboxSections([], data, null, null, new Map([[key, Date.now()]]), new Map([[key, 'card']]));
    expect([...result.working, ...result.waiting]).toEqual([]);
  });

  it('discards far future and missing readings and retains the newest valid sighting across machines', () => {
    const now = Date.parse('2026-12-01T09:00:00Z');
    const sessions = [null, now + 120001, now + 120000, now - 400000].map((at, i) => ({
      conversationRef: i < 2 ? 'telegram:7' : 'telegram:8', status: 'running', machineId: 'desk',
      telemetry: at ? { lastActivity: new Date(at).toISOString() } : {},
    }));
    const result = m.inboxActivity({ sessions, pool: { machines: [{ machineId: 'desk', nickname: 'Desk', isSelf: true }], failed: [], truncated: ['other'] } }, now);
    expect([...result.times]).toEqual([['telegram:8', now]]);
    expect(result.unchecked).toEqual(expect.arrayContaining(['Desk', 'another computer']));
    const unknown = m.inboxActivity({ sessions: [], pool: { selfMachineId: 'local',
      failed: [{ machineId: 'local' }, { machineId: 'away' }], truncated: ['other'],
      machines: [{ machineId: 'local', nickname: 'local', isSelf: true }] } }, now);
    expect(unknown.unchecked).toEqual(['the computer serving this dashboard', 'another computer']);
  });

  it('counts one working and three waiting projects beyond fifty newer chats and fills the row once', () => {
    const newer = m.listRows({ conversations: Array.from({ length: 50 }, (_, i) => ({
      platform: 'telegram', id: i + 1, title: 'Walk ' + i, lastActivity: '2026-10-05T12:00:00Z',
    })) });
    const projects = ['Bridge', 'Wharf', 'Canal', 'Lake'].map((title, i) => ({
      conversationKey: 'telegram:' + (51 + i), title, conversationName: title, chatActivity: i ? 'waiting' : 'working',
    }));
    const data = { complete: true, projects };
    const before = m.inboxSections(newer, data, null, null, new Map([['telegram:51', Date.now()]]));
    expect(before.working.map(r => r.key)).toEqual(['telegram:51']);
    expect(before.waiting.map(r => r.title)).toEqual(['Canal', 'Lake', 'Wharf']);
    expect(before.other).toEqual(newer);
    const loaded = m.listRows({ conversations: [{ platform: 'telegram', id: 52, title: 'Wharf',
      lastActivity: '2026-10-01T12:00:00Z', lastPreview: 'On the pier', unreadCount: 2 }] });
    const after = m.inboxSections([...newer, ...loaded], data, null, null, new Map([['telegram:51', Date.now()]]));
    expect(after.waiting.map(r => r.title)).toEqual(['Wharf', 'Canal', 'Lake']);
    expect(after.waiting[0]).toEqual(loaded[0]);
  });

  it('omits ambiguous and Chief projects and never invents recent chats from an incomplete list', () => {
    const projects = ['telegram:8', 'telegram:8', 'telegram:9', UUID].map(conversationKey => ({
      conversationKey, title: 'River', conversationName: 'River', chatActivity: 'working',
    }));
    const split = m.inboxSections([], { complete: true, projects }, 'telegram:9', null, new Map([['app:' + UUID, Date.now()]]));
    expect(split.working.map(r => r.key)).toEqual(['app:' + UUID]);
    expect(split.other).toEqual([]);
    expect(m.inboxSections([], { complete: false, projects }, null)).toEqual({ working: [], waiting: [], other: [] });
  });

  it('folds only positive background signals and never counts a request from unread messages', () => {
    const rows = m.listRows({ conversations: Array.from({ length: 9 }, (_, i) => ({ platform: 'telegram', id: i+1, unreadCount: 3 })) });
    const projects = rows.map((r, i) => ({ conversationKey: r.key, state: 'moving', chatActivity: i === 2 ? 'waiting' : 'working' }));
    // What keeps a project in the ordinary list is the server's own rule (work-projects-read.test.ts); here it says null.
    for (const i of [3, 4, 5, 6]) Object.assign(projects[i], { chatActivity: null });
    Object.assign(projects[1], { cards: [{ lane: 'done' }], done: { waitingForYou: 1 } });
    Object.assign(projects[7], { chatActivity: undefined });
    projects.push({ ...projects[8] });
    const data = { complete: true, projects };
    const split = m.inboxSections(rows, data, rows[0].key, null, new Map([[rows[1].key, Date.now()]]));
    expect(split.working).toEqual([rows[1]]);
    expect(split.waiting).toEqual([rows[2]]);
    expect(split.other).toEqual([rows[0], ...rows.slice(3)]);
    expect(m.inboxSections(rows, { ...data, complete: false }, null).other).toEqual(rows);
    expect(m.inboxSections(rows, null, null).other).toEqual(rows);
    expect(m.listViewFrom('inbox')).toBe('inbox');
  });
});

describe('Projects in Chats', () => {
  it('places a Chief child and its replies once under the unique project named by its cards', () => {
    const chief = 'telegram:10';
    const key = 'app:' + UUID;
    const rows = m.listRows({ conversations: [
      { platform: 'telegram', id: 10, title: 'Chief' },
      { platform: 'app', id: UUID, title: 'Plans', parentConversationKey: chief },
      { platform: 'telegram', id: 31, title: 'Notes', parentConversationKey: key },
      { platform: 'telegram', id: 32, title: 'Plans', parentConversationKey: chief },
      { platform: 'telegram', id: 33, title: 'Other', parentConversationKey: 'telegram:21' },
      { platform: 'telegram', id: 34, title: 'Unknown', parentConversationKey: 'telegram:99' },
    ] });
    const cards = [UUID, UUID, 'telegram:33', 'telegram:34', 'telegram:35'].map((conversationKey, i) => ({ id: 'wc_' + i, conversationKey }));
    const first = { conversationKey: 'telegram:20', cards };
    const second = { conversationKey: 'telegram:21', cards: [] };
    const tree = m.projectChatTree(rows, { complete: true, projects: [first, second] }, null, chief, 'recent', '');
    expect(tree.index.get(key)?.key).toBe('project/telegram:20');
    expect(tree.index.get('telegram:31')?.key).toBe('project/telegram:20');
    expect(tree.visible.filter(r => r.key === key).length).toBe(1);
    expect(tree.byKey.get(key)?.parent).toBe(chief);
    expect(tree.index.has(chief)).toBe(false);
    expect(tree.index.has('telegram:32')).toBe(false);
    expect(tree.index.get('telegram:33')?.key).toBe('project/telegram:21');
    expect(tree.index.has('telegram:34')).toBe(false);
    expect(tree.byKey.has('telegram:35')).toBe(false);
    const href = '#/work/chats?c=' + encodeURIComponent(key);
    expect(m.projectRequest(tree, href, href)?.group).toBe('project/telegram:20');
    const partial = m.projectChatTree(rows, { complete: false, projects: [first, second] }, null, chief, 'recent', '');
    expect(partial.index.get(key)?.key).toBe('family/' + key);
    expect(partial.index.get('telegram:31')?.key).toBe('family/' + key);
    const other = { ...second, cards: [{ id: 'wc_other', conversationKey: key }] };
    for (const projects of [[first, other], [other, first]]) {
      const ambiguous = m.projectChatTree(rows, { complete: true, projects }, null, chief, 'recent', '');
      expect(ambiguous.index.get(key)?.key).toBe('family/' + key);
    }
  });
  it('a chat with no verified name shows the unnamed label instead of its project title', () => {
    const projects = [{ conversationKey: 'telegram:99', title: 'Library project', conversationName: 'topic-99' }];
    const tree = m.projectChatTree([], { projects }, null, null, 'recent', '');
    expect(tree.visible[0].title).toBe('Unnamed conversation');
  });
  it('keeps the full project tree and associates a deep question with just its real project', () => {
    const rows = m.listRows({ conversations: [
      { platform: 'telegram', id: 12, title: '💧 Water', parentConversationKey: 'telegram:11', lastActivity: '2026-12-11T04:00:00Z' },
      { platform: 'telegram', id: 11, title: 'Garden', parentConversationKey: 'telegram:10', lastActivity: '2026-12-12T04:00:00Z' },
      { platform: 'telegram', id: 10, title: '🏡 Home', lastActivity: '2026-12-10T04:00:00Z' },
      { platform: 'slack', id: -123, title: 'Cooking' },
      { platform: 'slack', id: -124, title: 'Recipes', parentConversationKey: 'slack:-123' },
    ] });
    const data = { projects: [{ conversationKey: 'telegram:10', title: 'Old title', cards: [{ id: 'wc_1' }] }, { conversationKey: UUID, title: '📚 Books' }] };
    const tree = m.projectChatTree(rows, data, null, null, 'recent', '');
    expect(tree.visible.map(r => r.key).slice(0, 3)).toEqual(['telegram:11', 'telegram:12', 'telegram:10']);
    expect(tree.visible).toHaveLength(6);
    expect(tree.index.get('slack:-124')).toEqual(tree.index.get('slack:-123'));
    expect(tree.links.size).toBe(2);
    const href = '#/work/chats?c=telegram%3A12';
    expect(m.projectRequest(tree, href, href)).toEqual({ group: 'project/telegram:10', path: '🏡 Home › Garden', target: href });
    expect(m.projectRequest(tree, href, 'https://other.invalid/')).toBeNull();
    const card = '#/work/board?card=wc_1';
    expect(m.projectRequest(tree, card, card)?.group).toBe('project/telegram:10');
    expect(m.projectChatTree(rows, data, null, null, 'name', 'slack').visible.map(r => r.title)).toEqual(['Cooking', 'Recipes']);
  });
});

describe('current notices and earlier chats', () => {
  it('groups only attested histories under the configured chat and keeps them independent until it arrives', () => {
    const rows = m.listRows({ conversations: [77, 55, 44].map(id => ({
      platform: 'telegram', id, title: id === 77 ? 'Renamed' : 'Attention',
    })) });
    const attention = { current: 'telegram:77', earlier: ['telegram:55', 'telegram:55', 'telegram:66', 'telegram:77'] };
    const split = (m.splitPinned as any)(rows, [rows[1]], attention);
    expect(split.rest.map((r: { key: string }) => r.key)).toEqual(['telegram:77', 'telegram:44']);
    expect(split.pinned).toEqual([]);
    expect(split.current).toBe('telegram:77');
    expect(split.history.map((h: { ref: unknown }) => m.hashFor(h.ref))).toEqual([
      '#/work/chats?c=telegram%3A55', '#/work/chats?c=telegram%3A66',
    ]);
    expect(split.history[0]).toMatchObject({ row: rows[1], pinned: true });
    expect((m.splitPinned as any)(rows.slice(1), [], attention)).toEqual({ pinned: [], rest: rows.slice(1) });
    expect(m.splitPinned(rows, [])).toEqual({ pinned: [], rest: rows });
  });

  it('keeps one copy of a conversation even when the same page repeats it', () => {
    const rows = m.listRows({ conversations: [77, 55].map(id => ({ platform: 'telegram', id })) });
    expect(m.mergeListPages([], [rows[0], rows[0], rows[1]])).toEqual(rows);
  });
});

describe('Unread divider position', () => {
  it('orders equal times by server id and waits for the page that reaches the cursor', () => {
    const rows = ['c', 'b'].map(id => ({ id, pos: { id, atMs: 10 } }));
    const cursor = { id: 'a', atMs: 10 };
    expect(m.firstUnreadId(cursor, rows, false)).toBeNull();
    expect(m.firstUnreadId(cursor, [...rows, { id: 'a', pos: cursor }], false)).toBe('b');
    expect(m.firstUnreadId({ id: 'c', atMs: 10 }, rows, true)).toBeNull();
    expect(m.firstUnreadId(null, rows, true)).toBeNull();
  });
  it('puts a confirmed all-unread baseline above the first server row', () => {
    const rows = ['local:1', 'a', 'b'].map((id, atMs) => ({ id, pos: { id, atMs } }));
    expect(m.firstUnreadId({ id: '', atMs: 0 }, rows, true)).toBe('a');
  });
});

it('photos sent together: the message that now carries them replaces one shown alone, and each number finds it', () => {
  const row = (messageId: number, extra = {}) => ({ messageId, fromUser: true, text: 'x', timestamp: '2026-01-05T10:00:01.000Z', ...extra });
  const shown = m.bubbles('telegram', [row(101), row(102), row(103)]);
  const list = m.mergeBubbles(shown, m.bubbles('telegram', [row(101, { joinedMessageIds: [102] })]));
  expect(list.map((b: { id: string }) => b.id)).toEqual(['101', '103']);
  // The first photo was read alone; with the second one the same message is reported again, up to the second.
  const sent = m.readMarkFor({ kind: 'telegram', id: '42' }, m.bubbles('telegram', [row(101)]), null, null);
  expect(m.readMarkFor({ kind: 'telegram', id: '42' }, m.bubbles('telegram', [row(101, { joinedMessageIds: [102] })]), null, sent)).toMatchObject({ id: 'in:102' });
  expect(m.bubbleOf(list, '102').id).toBe('101');
  expect(m.bubbleOf(list, '103').id).toBe('103');
  expect(m.bubbleOf(list, '104')).toBeUndefined();
});
