/**
 * Chat placements (src/core/ChatPlacements.ts): the agent places chats in the Chief of Staff tree and takes them back;
 * what the owner chose or removed always wins, whatever order the records arrive in. Invented chats only.
 */
import { describe, it, expect } from 'vitest';
import { ChatPlacements, parsePlacementRows, type ChatPlacementsServer, type PlacementResult } from '../../src/core/ChatPlacements.js';
import { machinesWithoutPlacements, machinesWithoutQuotedReplies } from '../../src/server/chatPlacementServer.js';
import { buildBindingPut, buildChatGroupPut, chatGroupMembers, chiefOfStaffRecordStoreSchema, foldChatGroups, foldTreeState, parseChatGroup, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';

const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });
function emit(entries: UnionEntry[], physical: number, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null, origin = 'm_a') {
  const hlc: HlcTimestamp = { physical, logical: 0, node: origin };
  const data = build(hlc, origin); if (!data) return;
  const v = chiefOfStaffRecordStoreSchema.validate(data, ctx()); if (!v) return;
  entries.push({ data: { ...v, recordKey: data.recordKey, hlc, op: data.op, origin }, origin });
}

/** Machines that each hold their own records and see the others' once `sync` ran. */
describe('what a machine that answers must know first', () => {
  it('names an older one, passes over one that is away, and does not know while nothing is known about the others', () => {
    const machine = (machineId: string, seamlessnessFlags: object, online = true) => ({ machineId, online, nickname: `${machineId} computer`, seamlessnessFlags }) as never;
    const pool = [machine('here', {}), machine('attic', { chatPlacements: true }), machine('shed', { quotedReplies: true }), machine('barn', {}, false)];
    expect(machinesWithoutQuotedReplies(pool, 'here')).toEqual(['attic computer']);
    expect(machinesWithoutPlacements(pool, 'here')).toEqual(['shed computer']);
    expect(machinesWithoutQuotedReplies(pool, 'here', true)).toEqual(['attic computer', 'shed computer']);
    expect(machinesWithoutQuotedReplies(null, 'here')).toBeNull();
    expect(machinesWithoutQuotedReplies(null, null)).toEqual([]);
  });
});

describe('ChatPlacements', () => {
  const PROJECT = 'telegram:42', ROOT = 'telegram:9';
  let clock = 1_800_000_000_000;
  function machine(id: string, server: Partial<ChatPlacementsServer> = {}, lease = true) {
    const own: UnionEntry[] = [], seen: UnionEntry[] = [];
    let readable = true;
    const placements = new ChatPlacements({
      enabled: () => true, holdsLease: () => lease, root: () => ROOT, now: () => clock,
      emit: (recordKey, build) => {
        const before = own.length;
        emit(own, ++clock, build as never, id);
        return { outcome: own.length > before ? 'emitted' : 'skipped' };
      },
      loadComplete: () => (readable ? [...own, ...seen] : null),
    });
    placements.connect({ ownerChoices: async () => new Set(), machinesWithout: () => [], registryProjects: () => new Set([PROJECT]), projectParents: () => new Map(), mayShow: () => true, ...server });
    return { placements, own, all: () => [...own, ...seen], tree: () => foldTreeState([...own, ...seen]), breakRead: () => { readable = false; }, hear: (from: { own: UnionEntry[] }) => { seen.push(...from.own); } };
  }
  const row = (chat: string, parent: string | null = PROJECT, kind: 'project' | 'helper' | 'test' = 'project') => ({ chat, parent, kind, basis: 'content' as const });
  const said = (r: PlacementResult) => (r.ok ? r.rows.map((x) => ('reason' in x ? x.reason : x.result)) : r.reason);

  it('places a chat once, also under one that the same batch places, and a second run changes nothing', async () => {
    const m = machine('m_a');
    const rows = [row('telegram:3', 'telegram:2', 'helper'), row('telegram:2'), row('telegram:4', null, 'test')];
    expect(said(await m.placements.place('garden', rows, true))).toEqual(['would-place', 'would-place', 'would-place']);
    expect(m.own).toHaveLength(0);
    expect(said(await m.placements.place('garden', rows, false))).toEqual(['placed', 'placed', 'placed']);
    expect(m.tree().get('telegram:3')).toEqual({ conversationKey: 'telegram:3', parentConversationKey: 'telegram:2', importBatch: 'garden', importKind: 'helper' });
    expect(said(await m.placements.place('garden', rows, false))).toEqual(['already-placed', 'already-placed', 'already-placed']);
    expect(m.own).toHaveLength(3);
    expect(m.placements.batches()).toEqual([{ batch: 'garden', placed: 3 }]);
  });

  it('leaves out what is not clear: no project above, a loop, two parents for one chat, a project, the root', async () => {
    const m = machine('m_a');
    emit(m.own, ++clock, buildBindingPut({ conversationKey: 'telegram:43', goal: 'Water the garden', doneDefinition: [{ id: 'd1', kind: 'judgment', text: 'The garden is green' }], checkCadenceHours: 24, linked: { repos: [], branches: [], domains: [] }, confirmedBy: 'owner', confirmedAt: new Date(clock).toISOString() } as never) as never, 'm_a');
    const rows = [row('telegram:1', 'telegram:70'), row('telegram:2', 'telegram:3'), row('telegram:3', 'telegram:2'), row('telegram:4'), row('telegram:4', 'telegram:43'),
      row(PROJECT, 'telegram:43'), row('telegram:43'), row(ROOT), row('telegram:5', 'telegram:43')];
    const r = await m.placements.place('garden', rows, false);
    expect(said(r)).toEqual(['parent-not-in-a-project', 'parent-not-in-a-project', 'parent-not-in-a-project', 'twice', 'twice', 'is-project', 'is-project', 'is-root', 'placed']);
    expect(parsePlacementRows([{ ...row('telegram:1'), note: 'x' }])).toBeNull();
    expect(parsePlacementRows([row('telegram:1'), row('not a key')])).toBeNull();
    const read = { checkedAt: '2026-05-05T10:00:00.000Z', source: 'logs' };
    for (const wrong of [{ checkedAt: read.checkedAt }, { ...read, checkedAt: '2026-05-05' }, { ...read, checkedAt: '2999-01-01T00:00:00.000Z' }, { ...read, note: 'x' }, null])
      expect(parsePlacementRows([{ ...row('telegram:1'), noPersonFound: wrong }])).toBeNull();
  });

  it('takes a later reading of who wrote there for a chat already in place, and changes nothing else of it', async () => {
    const m = machine('m_a');
    const read = (day: string) => ({ checkedAt: `2026-05-${day}T10:00:00.000Z`, source: 'logs' });
    const place = async (batch: string, over: object) => said(await m.placements.place(batch, parsePlacementRows([{ ...row('telegram:6', null, 'test'), ...over }])!, false));
    expect(await place('garden', {})).toEqual(['placed']);
    expect(await place('reading', { kind: 'old', noPersonFound: read('05') })).toEqual(['placed']);
    const node = { conversationKey: 'telegram:6', parentConversationKey: null, importBatch: 'garden', importKind: 'test' };
    expect(m.tree().get('telegram:6')).toEqual({ ...node, noPersonFound: read('05') });
    expect(await place('reading', { noPersonFound: read('05') })).toEqual(['already-placed']);
    expect(await place('reading', { noPersonFound: read('04') })).toEqual(['already-placed']);
    expect(await place('reading', { parent: PROJECT, noPersonFound: read('06') })).toEqual(['already-placed']);
    expect(await place('reading', { noPersonFound: read('07') })).toEqual(['placed']);
    expect(said(await m.placements.undo('garden', null))).toEqual(['taken-back']);
    expect(m.tree().has('telegram:6')).toBe(false);
    expect(await place('reading', { noPersonFound: read('08') })).toEqual(['taken-back-before']);
    expect(await m.placements.ownerMoved('telegram:7', null, 'invented', '2026-05-01T10:00:00.000Z')).toBe(true);
    expect(said(await m.placements.place('reading', [{ ...row('telegram:7', null, 'old'), noPersonFound: read('05') }], false))).toEqual(['owner-decided']);
  });

  it('puts a project under the parent the registry names, keeps it a project, and only there', async () => {
    const CHILD = 'telegram:50', LOOSE = 'telegram:51', projects = new Set([PROJECT, CHILD, LOOSE, 'telegram:52', 'telegram:53']);
    const server = { registryProjects: () => projects, projectParents: () => new Map([[CHILD, PROJECT], ['telegram:52', 'telegram:53']]) };
    const m = machine('m_a', server);
    await m.placements.ownerMoved('telegram:53', 'telegram:52', 'move-one', new Date(clock).toISOString());
    const rows = [row('telegram:6', CHILD), row(CHILD), row(LOOSE), row('telegram:52', 'telegram:53')];
    expect(said(await m.placements.place('garden', [row(CHILD, LOOSE), row(LOOSE, null)], false))).toEqual(['is-project', 'is-project']);
    expect(said(await m.placements.place('garden', rows, false))).toEqual(['placed', 'placed', 'is-project', 'loop']);
    expect([...m.tree().values()].filter((n) => n.importBatch).map((n) => [n.conversationKey, n.parentConversationKey, n.role])).toEqual([['telegram:6', CHILD, undefined], [CHILD, PROJECT, undefined]]);
    // Taken back it stands where it stood; its own chats stay with it.
    expect(said(await m.placements.undo('garden', CHILD))).toEqual(['taken-back']);
    expect([...m.tree().keys()].sort()).toEqual(['telegram:53', 'telegram:6']);
    expect(said(await m.placements.place('orchard', [row(CHILD)], false))).toEqual(['taken-back-before']);
    // A removal the owner made before, on a machine that was away, wins when it arrives.
    const here = machine('m_a', server), away = machine('m_b', server);
    await away.placements.ownerMoved(CHILD, null, 'move-two', new Date(clock).toISOString());
    expect(said(await here.placements.place('garden', [row(CHILD)], false))).toEqual(['placed']);
    here.hear(away);
    expect(here.tree().get(CHILD)).toEqual({ conversationKey: CHILD, parentConversationKey: null });
    expect(said(await here.placements.place('orchard', [row(CHILD)], false))).toEqual(['owner-decided']);
  });

  it('writes nothing while something it needs cannot be read or an owner change waits', async () => {
    const rows = [row('telegram:1')];
    for (const [server, answer] of [
      [{ ownerChoices: async () => null }, 'owner-changes-unreadable'],
      [{ registryProjects: () => null }, 'projects-unreadable'],
      [{ projectParents: () => null }, 'projects-unreadable'],
      [{ machinesWithout: () => null }, 'machines-unreadable'],
      [{ mayShow: () => { throw new Error('unreadable'); } }, 'visibility-unreadable'],
      [{ ownerChoices: async () => new Set(['telegram:1']) }, ['owner-change-waiting']],
    ] as Array<[Partial<ChatPlacementsServer>, unknown]>) {
      const m = machine('m_a', server);
      expect(said(await m.placements.place('garden', rows, false))).toEqual(answer);
      expect(m.own).toHaveLength(0);
    }
    // Only the machine that leads places. So an older machine that leads means: nothing is placed.
    expect(said(await machine('m_a', { machinesWithout: () => ['Attic computer'] }, false).placements.place('garden', rows, false))).toBe('not-this-machine');
    const broken = machine('m_a'); broken.breakRead();
    expect(said(await broken.placements.place('garden', rows, false))).toBe('history-unreadable');
  });

  it('places also while a machine is too old to know placements, and names that machine', async () => {
    const m = machine('m_a', { machinesWithout: () => ['Attic computer'] }), rows = [row('telegram:1')];
    for (const [preview, result] of [[true, 'would-place'], [false, 'placed']] as const)
      expect(await m.placements.place('garden', rows, preview)).toEqual({ ok: true, rows: [{ chat: 'telegram:1', result }], olderMachines: ['Attic computer'] });
    expect(m.tree().get('telegram:1')).toMatchObject({ parentConversationKey: PROJECT, importBatch: 'garden' });
  });

  it('never writes over a place the owner chose or removed', async () => {
    const m = machine('m_a');
    expect(await m.placements.ownerMoved('telegram:1', 'telegram:43', 'move-one', new Date(clock).toISOString())).toBe(true);
    expect(await m.placements.ownerMoved('telegram:2', null, 'move-two', new Date(clock).toISOString())).toBe(true);
    expect(said(await m.placements.place('garden', [row('telegram:1'), row('telegram:2')], false))).toEqual(['owner-decided', 'owner-decided']);
    expect(m.tree().get('telegram:2')).toEqual({ conversationKey: 'telegram:2', parentConversationKey: null });
  });

  it('takes back a whole batch, leaves the chat the owner moved, and does not place the same row again', async () => {
    const m = machine('m_a');
    await m.placements.place('garden', [row('telegram:1'), row('telegram:2'), row('telegram:3')], false);
    await m.placements.ownerMoved('telegram:2', 'telegram:43', 'move-one', new Date(clock).toISOString());
    expect(said(await m.placements.undo('garden', 'telegram:3'))).toEqual(['taken-back']);
    expect(said(await m.placements.undo('garden', null))).toEqual(['taken-back']);
    expect([...m.tree().keys()]).toEqual(['telegram:2']);
    expect(said(await m.placements.undo('garden', 'telegram:2'))).toEqual(['changed-meanwhile']);
    expect(said(await m.placements.place('orchard', [row('telegram:1')], false))).toEqual(['taken-back-before']);
    // A corrected row is a new one.
    expect(said(await m.placements.place('orchard', [row('telegram:1', 'telegram:2')], false))).toEqual(['parent-not-in-a-project']);
    await m.placements.place('orchard', [row('telegram:5')], false);
    expect(said(await m.placements.place('orchard', [row('telegram:1', 'telegram:5')], false))).toEqual(['placed']);
    await m.placements.undo('orchard', 'telegram:1');
    expect(said(await m.placements.place('beds', [row('telegram:1')], false))).toEqual(['taken-back-before']);
  });

  it('an owner move made earlier on a machine out of reach wins over the placement, in either order of arrival', async () => {
    const away = machine('m_b'), here = machine('m_a');
    await away.placements.ownerMoved('telegram:1', 'telegram:43', 'move-one', new Date(clock).toISOString());
    await away.placements.ownerMoved('telegram:2', null, 'move-two', new Date(clock).toISOString());
    expect(said(await here.placements.place('garden', [row('telegram:1'), row('telegram:2')], false))).toEqual(['placed', 'placed']);
    for (const union of [[...here.own, ...away.own], [...away.own, ...here.own]]) {
      expect(foldTreeState(union).get('telegram:1')).toEqual({ conversationKey: 'telegram:1', parentConversationKey: 'telegram:43' });
      expect(foldTreeState(union).get('telegram:2')).toEqual({ conversationKey: 'telegram:2', parentConversationKey: null });
    }
    here.hear(away);
    expect(said(await here.placements.undo('garden', null))).toEqual([]);
  });

  it('two owner moves two seconds apart: the older one, arriving last or again, never undoes the newer', async () => {
    for (const newer of [PROJECT, null]) {
      const away = machine('m_b'), here = machine('m_a');
      const first = new Date(clock).toISOString();
      clock += 2_000;
      await here.placements.ownerMoved('telegram:1', newer, 'newer', new Date(clock).toISOString());
      clock += 2_000;
      // The older one reaches both machines only now: each writes it later than the newer one was written.
      await away.placements.ownerMoved('telegram:1', 'telegram:43', 'older', first);
      expect(away.tree().get('telegram:1')?.parentConversationKey).toBe('telegram:43');
      await here.placements.ownerMoved('telegram:1', 'telegram:43', 'older', first);
      await here.placements.ownerMoved('telegram:1', 'telegram:43', 'older', first);
      expect(here.own).toHaveLength(2);
      away.hear(here); here.hear(away);
      for (const m of [here, away]) expect(m.tree().get('telegram:1')).toEqual({ conversationKey: 'telegram:1', parentConversationKey: newer });
    }
  });

  it('a move he takes back leaves the chat as it was: placed by the agent, taken back before, or nowhere', async () => {
    const m = machine('m_a');
    const move = (chat: string, parent: string | null, id: string) => m.placements.ownerMoved(chat, parent, id, new Date(clock).toISOString());
    await m.placements.place('garden', [row('telegram:1', PROJECT, 'helper'), row('telegram:3')], false);
    await m.placements.undo('garden', 'telegram:3');
    const before = [...m.tree().values()];
    for (const chat of ['telegram:1', 'telegram:2', 'telegram:3']) await move(chat, 'telegram:43', `move-${chat}`);
    for (const chat of ['telegram:1', 'telegram:2', 'telegram:3']) await m.placements.ownerCanceled(`move-${chat}`);
    expect([...m.tree().values()]).toEqual(before);
    const written = m.own.length;
    await m.placements.ownerCanceled('move-telegram:1');
    await m.placements.ownerCanceled('never-made');
    expect(m.own).toHaveLength(written);
    // Nothing became a decision of his: the batch can still be taken back, and the row taken back before stays out.
    expect(said(await m.placements.place('orchard', [row('telegram:2'), row('telegram:3')], false))).toEqual(['placed', 'taken-back-before']);
    expect(said(await m.placements.undo('garden', null))).toEqual(['taken-back']);
    expect([...m.tree().keys()]).toEqual(['telegram:2']);
  });

  it('of two waiting moves he takes back the later one first, or the earlier one first', async () => {
    for (const order of [['second', 'first'], ['first', 'second']]) {
      const m = machine('m_a');
      await m.placements.place('garden', [row('telegram:1')], false);
      for (const [id, parent] of [['first', 'telegram:43'], ['second', 'telegram:44']]) await m.placements.ownerMoved('telegram:1', parent, id, new Date(++clock).toISOString());
      await m.placements.ownerCanceled(order[0]);
      expect(m.tree().get('telegram:1')?.parentConversationKey).toBe(order[0] === 'second' ? 'telegram:43' : 'telegram:44');
      await m.placements.ownerCanceled(order[1]);
      expect(said(await m.placements.undo('garden', null))).toEqual(['taken-back']);
      expect(m.tree().size).toBe(0);
    }
  });

  it('a move into its own branch is not written', async () => {
    const m = machine('m_a');
    await m.placements.place('garden', [row('telegram:1'), row('telegram:2', 'telegram:1')], false);
    expect(await m.placements.ownerMoved('telegram:1', 'telegram:2', 'loop', new Date(clock).toISOString())).toBe(false);
    expect(m.tree().get('telegram:1')?.parentConversationKey).toBe(PROJECT);
  });

  const APP = 'app:2d7c4e10-5b3f-4c8a-9e21-6f0a1b2c3d4e';
  it('makes one group of a Telegram chat and an app chat, also when it is sent twice, and takes it back', async () => {
    const m = machine('m_a'), other = machine('m_b');
    const made = await m.placements.makeGroup({ title: 'Harbour walk', chats: ['telegram:5', APP] });
    if (!made.ok) throw new Error(made.reason);
    expect(await m.placements.makeGroup({ title: 'Harbour walk', chats: [APP, 'telegram:5'] })).toEqual(made);
    expect(m.own).toHaveLength(1);
    const group = { id: made.id, title: 'Harbour walk', chats: ['telegram:5', APP], place: null };
    other.hear(m);
    expect([m.placements.groups(), other.placements.groups()]).toEqual([[group], [group]]);
    expect(await m.placements.removeGroup(made.id)).toEqual(made);
    expect(m.placements.groups()).toEqual([]);
    expect(await m.placements.removeGroup(made.id)).toEqual({ ok: false, reason: 'no-such-group' });
    expect(m.tree().size).toBe(0);
  });

  it('refuses a whole group and names each chat that has another place', async () => {
    const m = machine('m_a', { ownerChoices: async () => new Set(['telegram:4']), mayShow: (chat) => chat !== 'telegram:6' });
    await m.placements.place('garden', [row('telegram:2'), row('telegram:21', 'telegram:2', 'helper')], false);
    expect(await m.placements.ownerMoved('telegram:3', null, 'owner-change-1', new Date(++clock).toISOString())).toBe(true);
    const chats = [PROJECT, 'telegram:2', 'telegram:21', 'telegram:3', 'telegram:4', 'telegram:6', ROOT, 'telegram:7'];
    expect(await m.placements.makeGroup({ title: 'Harbour walk', chats })).toEqual({ ok: false, reason: 'chats-refused', chats: [
      { chat: PROJECT, reason: 'is-project' }, { chat: 'telegram:2', reason: 'in-a-project' }, { chat: 'telegram:21', reason: 'in-a-project' }, { chat: 'telegram:3', reason: 'owner-decided' },
      { chat: 'telegram:4', reason: 'owner-change-waiting' }, { chat: 'telegram:6', reason: 'not-visible' }, { chat: ROOT, reason: 'is-root' }] });
    expect(m.placements.groups()).toEqual([]);
    expect((await m.placements.makeGroup({ title: 'Harbour walk', chats: ['telegram:7', 'telegram:8'] })).ok).toBe(true);
    expect(await m.placements.makeGroup({ title: 'Boat trip', chats: ['telegram:8', 'telegram:10'] })).toEqual({ ok: false, reason: 'chats-refused', chats: [{ chat: 'telegram:8', reason: 'in-another-group' }] });
    // A place the owner chooses later wins over the group.
    expect(await m.placements.ownerMoved('telegram:8', PROJECT, 'owner-change-2', new Date(++clock).toISOString())).toBe(true);
    expect(m.placements.groups()![0].chats).toEqual(['telegram:7']);
    m.breakRead();
    expect([await m.placements.makeGroup({ title: 'Boat trip', chats: ['telegram:10', 'telegram:11'] }), m.placements.groups()]).toEqual([{ ok: false, reason: 'history-unreadable' }, null]);
    expect(await machine('m_b', {}, false).placements.makeGroup({ title: 'Boat trip', chats: ['telegram:10', 'telegram:11'] })).toEqual({ ok: false, reason: 'not-this-machine' });
  });

  it('a group made of a place holds nothing while that chat is a project, and then the chat with all that stands under it', async () => {
    const hidden = new Set<string>(), m = machine('m_a', { mayShow: (chat) => !hidden.has(chat) });
    await m.placements.place('garden', [row('telegram:2'), row('telegram:21', 'telegram:2', 'helper')], false);
    await m.placements.ownerMoved('telegram:3', PROJECT, 'owner-change-1', new Date(++clock).toISOString());
    expect((await m.placements.makeGroup({ title: 'Old garden', place: PROJECT })).ok).toBe(true);
    const [group] = m.placements.groups()!, parents = new Map([...m.tree()].map(([key, node]) => [key, node.parentConversationKey]));
    // While the place may not be shown, the list of groups gives neither it nor the title away.
    hidden.add(PROJECT);
    expect(m.placements.groups()).toEqual([{ id: group.id, title: '', chats: null, place: null }]);
    hidden.clear();
    const now = (projects: string[]) => chatGroupMembers(group, { parents, projects: new Set(projects), root: ROOT }).sort();
    expect(now([PROJECT])).toEqual([]);
    expect(now([])).toEqual(['telegram:2', 'telegram:21', 'telegram:3', PROJECT].sort());
    // One of them that is a project itself keeps its own chats.
    expect(now(['telegram:2'])).toEqual(['telegram:3', PROJECT].sort());
  });

  it('places a new chat under a group made of a place, at any depth, and takes it back with its batch', async () => {
    const m = machine('m_a', { mayShow: (chat) => chat !== 'telegram:66' });
    await m.placements.ownerMoved('telegram:63', 'telegram:60', 'owner-change-1', new Date(++clock).toISOString());
    await m.placements.ownerMoved('telegram:66', 'telegram:60', 'owner-change-2', new Date(++clock).toISOString());
    expect((await m.placements.makeGroup({ title: 'Old garden', place: 'telegram:60' })).ok).toBe(true);
    const rows = [row('telegram:62', 'telegram:61', 'helper'), row('telegram:61', 'telegram:60'), row('telegram:64', 'telegram:63'),
      row('telegram:63', 'telegram:61'), row('telegram:65', 'telegram:66'), row('telegram:60', 'telegram:61')];
    // What the owner chose, a hidden parent and a loop are refused as under a project.
    expect(said(await m.placements.place('garden', rows, false))).toEqual(['placed', 'placed', 'placed', 'owner-decided', 'not-visible', 'loop']);
    const [group] = m.placements.groups()!, held = () => chatGroupMembers(group, { parents: new Map([...m.tree()].map(([key, node]) => [key, node.parentConversationKey])), projects: new Set(), root: ROOT }).sort();
    expect(held()).toEqual(['telegram:60', 'telegram:61', 'telegram:62', 'telegram:63', 'telegram:64', 'telegram:66']);
    expect(await m.placements.undo('garden', null)).toMatchObject({ ok: true });
    expect(held()).toEqual(['telegram:60', 'telegram:63', 'telegram:66']);
  });

  it('places no chat under a group that lists its chats or was taken back, and under a place that is a project again as under a project', async () => {
    const projects = new Set([PROJECT]), m = machine('m_a', { registryProjects: () => projects });
    const place = async (chat: string, parent: string, batch = 'garden') => said(await m.placements.place(batch, [row(chat, parent)], false));
    await m.placements.makeGroup({ title: 'Harbour walk', chats: ['telegram:5', APP] });
    expect([await place('telegram:70', 'telegram:5'), await place('telegram:70', APP)]).toEqual([['parent-not-in-a-project'], ['parent-not-in-a-project']]);
    const made = await m.placements.makeGroup({ title: 'Old garden', place: 'telegram:60' });
    if (!made.ok) throw new Error(made.reason);
    expect(await place('telegram:71', 'telegram:60')).toEqual(['placed']);
    projects.add('telegram:60');
    expect([await place('telegram:72', 'telegram:60'), await place('telegram:60', PROJECT)]).toEqual([['placed'], ['is-project']]);
    projects.delete('telegram:60');
    await m.placements.removeGroup(made.id);
    expect([await place('telegram:73', 'telegram:60'), await place('telegram:73', 'telegram:71')]).toEqual([['parent-not-in-a-project'], ['parent-not-in-a-project']]);
  });

  it('keeps a group record it cannot read without showing it, and refuses one in a wrong place', () => {
    const id = '7a1c9e52-3b4d-4f6a-8c0e-1d2f3a4b5c6d', hlc = { physical: 1, logical: 0, node: 'm_a' };
    const group = buildChatGroupPut(id, { title: ' Harbour walk ', chats: ['telegram:5', APP] })(hlc, 'm_a')!, read = (over: object) => chiefOfStaffRecordStoreSchema.validate({ ...group, ...over }, ctx());
    expect(read({})).toEqual({ recordType: 'chat-group', groupTitle: 'Harbour walk', groupChats: ['telegram:5', APP] });
    for (const later of [{ groupPlace: 'telegram:5' }, { groupChats: ['telegram:5'] }, { groupTitle: 7 }, { groupChats: undefined, groupTitle: undefined }]) expect(read(later)).toEqual({ recordType: 'chat-group' });
    for (const wrong of [{ op: 'delete' }, { recordKey: 'chat-group:garden' }, { recordKey: 'telegram:5' }, { recordType: 'tree' }]) expect(read(wrong)).toBeNull();
    for (const [title, chats, place] of [['Walk', ['telegram:5', 'telegram:5'], undefined], ['Walk', ['telegram:5', 'garden'], undefined], ['Walk', undefined, undefined], ['  ', undefined, 'telegram:5'], ['Walk', ['telegram:5', APP], 'telegram:5'], ['x'.repeat(121), undefined, 'telegram:5']])
      expect(parseChatGroup(title, chats, place)).toBeNull();
  });

  /** The owner's own saves, written straight into the list. */
  interface OwnerSaves {
    ownerPlaces(chat: string, to: { parent: string | null; group: string | null }, id: string, may: () => boolean): Promise<string>;
    ownerUndoes(id: string, may: () => boolean): Promise<string>;
    ownerGroup(id: string | null, title: string | null, change: string, may: () => boolean): Promise<string>;
    ownerSaved(id: string): { group: string } | undefined | null;
  }
  const owner = (m: { placements: ChatPlacements }) => m.placements as unknown as OwnerSaves;
  const yes = () => true, under = (parent: string | null) => ({ parent, group: null }), into = (group: string) => ({ parent: null, group });

  it('the owner moves a chat on a machine that does not lead, and takes it back to the exact place before, but not over something newer', async () => {
    const lead = machine('m_a'), away = machine('m_b', {}, false);
    await lead.placements.place('garden', [row('telegram:1', PROJECT, 'helper')], false);
    away.hear(lead);
    const before = [...away.tree().values()];
    // Without the right at the moment of the write nothing is written.
    expect(await owner(away).ownerPlaces('telegram:1', under('telegram:43'), 'move-0', () => false)).toBe('not-allowed');
    expect(away.own).toHaveLength(0);
    for (let sent = 0; sent < 2; sent++) for (const chat of ['telegram:1', 'telegram:2']) expect(await owner(away).ownerPlaces(chat, under('telegram:43'), `move-${chat}`, yes)).toBe('saved');
    expect(away.own).toHaveLength(2);
    lead.hear(away);
    for (const m of [lead, away]) expect(['telegram:1', 'telegram:2'].map((chat) => m.tree().get(chat)?.parentConversationKey)).toEqual(['telegram:43', 'telegram:43']);
    expect(said(await lead.placements.place('orchard', [row('telegram:1'), row('telegram:2')], false))).toEqual(['owner-decided', 'owner-decided']);
    // One stood under the project and one nowhere: both are there again, and a second Undo writes nothing more.
    expect(await owner(away).ownerUndoes('move-telegram:1', () => false)).toBe('not-allowed');
    for (let sent = 0; sent < 2; sent++) for (const chat of ['telegram:1', 'telegram:2']) expect(await owner(away).ownerUndoes(`move-${chat}`, yes)).toBe('saved');
    expect([[...away.tree().values()], away.own.length]).toEqual([before, 4]);
    // The same request again does not bring the move back.
    await owner(away).ownerPlaces('telegram:1', under('telegram:43'), 'move-telegram:1', yes);
    expect([...away.tree().values()]).toEqual(before);
    // A newer choice, here one saved by a machine whose clock is an hour ahead, stays; and the next one made here is newer than that.
    expect(await owner(away).ownerPlaces('telegram:1', under('telegram:43'), 'move-3', yes)).toBe('saved');
    expect(await away.placements.ownerMoved('telegram:1', 'telegram:44', 'ahead', new Date(clock + 3_600_000).toISOString())).toBe(true);
    expect(await owner(away).ownerUndoes('move-3', yes)).toBe('changed');
    expect(await owner(away).ownerPlaces('telegram:1', under(null), 'move-4', yes)).toBe('saved');
    expect(away.tree().get('telegram:1')?.parentConversationKey).toBeNull();
    expect(await owner(away).ownerUndoes('move-4', yes)).toBe('saved');
    expect(away.tree().get('telegram:1')?.parentConversationKey).toBe('telegram:44');
    expect([await owner(away).ownerUndoes('never-made', yes), await owner(away).ownerPlaces(ROOT, under(PROJECT), 'move-root', yes)]).toEqual(['changed', 'not-allowed']);
    away.breakRead();
    expect([await owner(away).ownerPlaces('telegram:2', under(null), 'move-5', yes), await owner(away).ownerUndoes('move-4', yes)]).toEqual(['not-written', 'not-written']);
  });

  it('does not take a move back into a circle', async () => {
    const m = machine('m_a');
    await m.placements.place('garden', [row('telegram:1'), row('telegram:2', 'telegram:1')], false);
    expect(await owner(m).ownerPlaces('telegram:2', under(PROJECT), 'out-of-1', yes)).toBe('saved');
    expect(await owner(m).ownerPlaces('telegram:1', under('telegram:2'), 'under-2', yes)).toBe('saved');
    expect(await owner(m).ownerUndoes('out-of-1', yes)).toBe('changed');
    expect(m.tree().get('telegram:2')?.parentConversationKey).toBe(PROJECT);
  });

  it('the owner makes a group on any machine, names it and moves chats in and out; the agent cannot take it back', async () => {
    const m = machine('m_a', {}, false), lead = machine('m_b');
    for (let sent = 0; sent < 2; sent++) expect(await owner(m).ownerGroup(null, 'New group', 'make-1', yes)).toBe('saved');
    expect(m.own).toHaveLength(1);
    const id = owner(m).ownerSaved('make-1')!.group, group = (chats: string[], title = 'Boat trip') => [{ id, title, chats, place: null, owner: true }];
    expect(m.placements.groups()).toEqual(group([], 'New group'));
    expect(await owner(m).ownerGroup(id, 'Boat trip', 'name-1', yes)).toBe('saved');
    expect(await owner(m).ownerGroup('0d5f0f2e-6b1c-4a77-9f63-2f4f6a1b7c80', 'Boat trip', 'name-2', yes)).toBe('not-allowed');
    expect(await owner(m).ownerPlaces('telegram:7', into(id), 'in-1', yes)).toBe('saved');
    expect(m.placements.groups()).toEqual(group(['telegram:7']));
    // The agent's own group loses the chat the owner takes over, and keeps one the owner puts in.
    lead.hear(m);
    const made = await lead.placements.makeGroup({ title: 'Harbour walk', chats: ['telegram:5', 'telegram:6'] });
    if (!made.ok) throw new Error(made.reason);
    m.hear(lead);
    expect(await owner(m).ownerPlaces('telegram:5', into(id), 'in-2', yes)).toBe('saved');
    expect(await owner(m).ownerPlaces('telegram:8', into(made.id), 'in-3', yes)).toBe('saved');
    const all = () => new Map(m.placements.groups()!.map((g) => [g.id, [...g.chats!].sort()]));
    expect(all()).toEqual(new Map([[id, ['telegram:5', 'telegram:7']], [made.id, ['telegram:6', 'telegram:8']]]));
    expect(await owner(m).ownerUndoes('in-2', yes)).toBe('saved');
    expect(all()).toEqual(new Map([[id, ['telegram:7']], [made.id, ['telegram:5', 'telegram:6', 'telegram:8']]]));
    // The agent takes back neither, and a removal it wrote without having seen the owner's record does not count.
    const late = machine('m_c'); late.hear(m); late.hear(lead);
    expect(await late.placements.removeGroup(id)).toEqual({ ok: false, reason: 'chats-refused', chats: [{ chat: 'telegram:7', reason: 'owner-decided' }] });
    expect((await late.placements.removeGroup(made.id)).ok).toBe(false);
    clock += 1000; emit(late.own, ++clock, buildChatGroupPut(id, null) as never, 'm_c'); m.hear(late);
    expect(all().has(id)).toBe(true);
    // Nor does one count that comes from a machine which had not heard of the owner's chat in the group.
    const blind = machine('m_d'); blind.hear(lead);
    expect((await blind.placements.removeGroup(made.id)).ok).toBe(true); m.hear(blind);
    expect(all().get(made.id)).toEqual(['telegram:5', 'telegram:6', 'telegram:8']);
    expect(await owner(m).ownerPlaces('telegram:8', under(null), 'out-3', yes)).toBe('saved');
    expect(all().has(made.id)).toBe(false);
    // An older build drops the fields it does not know: it shows no such group, and the chat in no place.
    const older = m.own.map(({ data, origin }) => { const { inGroup: _in, ownerIntent: _own, ...rest } = data; return { data: rest, origin }; });
    expect([foldChatGroups(older), foldTreeState(older).get('telegram:7')?.parentConversationKey]).toEqual([[], null]);
  });

  const why = 'The owner asked to take down this heading.';
  const agent = (m: ReturnType<typeof machine>) => m.placements as ChatPlacements & {
    removeGroup(key: string, reason: string): Promise<unknown>;
    restoreGroup(key: string): Promise<{ ok: boolean }>;
  };
  const remove = (m: ReturnType<typeof machine>, id: string) => agent(m).removeGroup(id, why);

  it('records an agent explanation and restores an empty long owner title on both machines', async () => {
    const lead = machine('m_a'), peer = machine('m_b'), title = 'Cloud atlas '.repeat(12).trim();
    await owner(lead).ownerGroup(null, title, 'atlas', yes);
    const before = lead.placements.groups()!, [{ id }] = before;
    expect(await lead.placements.removeGroup(id)).toEqual({ ok: false, reason: 'chats-refused', chats: [] });
    expect(await remove(lead, id)).toEqual({ ok: true, id });
    const record = lead.own[1].data;
    expect(record).toMatchObject({ groupRemoved: true, groupRemovalWhy: why, origin: 'm_a' });
    expect(record).not.toHaveProperty('ownerIntent');
    peer.hear(lead);
    expect([lead.placements.groups(), peer.placements.groups()]).toEqual([[], []]);
    // Simulate a reader which drops the unknown explanation field.
    const older = lead.all().map(({ data: { groupRemovalWhy: _why, ...data }, origin }) => ({ data, origin }));
    expect(foldChatGroups(older)).toMatchObject(before);
    expect(await agent(peer).restoreGroup(id)).toEqual({ ok: true, id });
    lead.hear(peer);
    expect([lead.placements.groups(), peer.placements.groups()]).toEqual([before, before]);
    expect(peer.own[0].data).not.toHaveProperty('ownerIntent');
    expect((await agent(lead).restoreGroup(id)).ok).toBe(false);
    expect(await owner(lead).ownerGroup(id, 'Wind', 'rename', yes)).toBe('saved');
    expect(foldChatGroups(lead.all().reverse())).toMatchObject([{ id, title: 'Wind', owner: true }]);
  });

  it('restores the original agent list when only a membership was the owner choice and keeps hidden chats private', async () => {
    const lead = machine('m_a'), peer = machine('m_b', { mayShow: c => c !== 'telegram:3' });
    await lead.placements.makeGroup({ title: 'Kites', chats: ['telegram:1', 'telegram:2'] });
    const [{ id }] = lead.placements.groups()!;
    await owner(lead).ownerPlaces('telegram:3', into(id), 'third', yes);
    const before = lead.placements.groups();
    peer.hear(lead);
    const hidden = machine('m_c', { mayShow: () => false });
    hidden.hear(lead);
    expect(await remove(hidden, id)).toEqual({ ok: false, reason: 'no-such-group' });
    expect(await peer.placements.removeGroup(id)).toEqual({ ok: false, reason: 'chats-refused',
      chats: ['telegram:1', 'telegram:2'].map(chat => ({ chat, reason: 'owner-decided' })) });
    expect(await remove(peer, id)).toEqual({ ok: true, id });
    expect(peer.placements.groups()).toEqual([]);
    expect(await agent(peer).restoreGroup(id)).toEqual({ ok: true, id });
    lead.hear(peer);
    expect(lead.placements.groups()).toEqual(before);
    expect(peer.placements.groups()![0].chats).toEqual(['telegram:1', 'telegram:2']);
    await owner(lead).ownerPlaces('telegram:3', under(null), 'leave', yes);
    expect(lead.placements.groups()![0]).not.toHaveProperty('owner');
  });

  it('a later owner rename supersedes a removal even when the removal arrives last', async () => {
    const lead = machine('m_a'), peer = machine('m_b');
    await owner(lead).ownerGroup(null, 'Clouds', 'sky', yes);
    const [{ id }] = lead.placements.groups()!;
    peer.hear(lead);
    expect(await remove(lead, id)).toEqual({ ok: true, id });
    await owner(peer).ownerGroup(id, 'Rain', 'rain', yes);
    lead.hear(peer);
    expect(foldChatGroups(lead.all().reverse())).toMatchObject([{ id, title: 'Rain', owner: true }]);
    expect((await agent(lead).restoreGroup(id)).ok).toBe(false);
  });

  it('a newer owner placement keeps the agent title even with an older member still present', async () => {
    const lead = machine('m_a'), peer = machine('m_b');
    await lead.placements.makeGroup({ title: 'Ribbons', chats: ['telegram:1', 'telegram:2'] });
    const [{ id }] = lead.placements.groups()!;
    await owner(lead).ownerPlaces('telegram:3', into(id), 'third', yes);
    peer.hear(lead);
    expect(await remove(lead, id)).toEqual({ ok: true, id });
    await owner(peer).ownerPlaces('telegram:4', into(id), 'fourth', yes);
    lead.hear(peer);
    for (const entries of [lead.all(), lead.all().reverse()]) {
      expect(foldChatGroups(entries)).toMatchObject([{ id, title: 'Ribbons', owner: true, chats: expect.arrayContaining(['telegram:3', 'telegram:4']) }]);
    }
  });

  it('an owner Undo of a deletion brings the group back although the agent had removed it elsewhere', async () => {
    for (const where of ['peer', 'lead']) {
      const lead = machine('m_a'), peer = machine('m_b');
      await owner(lead).ownerGroup(null, 'Kites', 'sky', yes);
      const [{ id }] = lead.placements.groups()!;
      await owner(lead).ownerPlaces('telegram:1', into(id), 'first', yes);
      const before = lead.placements.groups();
      peer.hear(lead);
      // Each machine removes the group before hearing the other. The owner's deletion is the later one.
      expect(await remove(lead, id)).toEqual({ ok: true, id });
      await owner(peer).ownerGroup(id, null, 'gone', yes);
      lead.hear(peer); peer.hear(lead);
      const undone = where === 'peer' ? peer : lead;
      expect(await owner(undone).ownerUndoes('gone', yes)).toBe('saved');
      lead.hear(peer); peer.hear(lead);
      for (const m of [lead, peer]) expect(m.placements.groups()).toEqual(before);
    }
  });

  it('an owner deletion wins even over a restore written on a machine still unaware of it', async () => {
    const lead = machine('m_a'), peer = machine('m_b');
    await owner(lead).ownerGroup(null, 'Kites', 'sky', yes);
    const [{ id }] = lead.placements.groups()!;
    peer.hear(lead);
    expect(await remove(lead, id)).toEqual({ ok: true, id });
    await owner(peer).ownerGroup(id, null, 'gone', yes);
    expect(await agent(lead).restoreGroup(id)).toEqual({ ok: true, id });
    lead.hear(peer);
    expect(lead.placements.groups()).toEqual([]);
    expect((await agent(lead).restoreGroup(id)).ok).toBe(false);
  });

  it('the owner removes a group: it is gone on every machine, its chats stay, and no agent brings it back, late or under another id', async () => {
    const lead = machine('m_a'), away = machine('m_b', {}, false);
    const made = await lead.placements.makeGroup({ title: 'Harbour walk', chats: ['telegram:1', 'telegram:2', 'telegram:3'] });
    if (!made.ok) throw new Error(made.reason);
    away.hear(lead);
    const before = structuredClone(away.placements.groups()), places = [...away.tree()], written = away.own.length;
    for (let sent = 0; sent < 2; sent++) expect(await owner(away).ownerGroup(made.id, null, 'gone-1', yes)).toBe('saved');
    expect(away.own).toHaveLength(written + 1);
    expect(await owner(away).ownerGroup('0d5f0f2e-6b1c-4a77-9f63-2f4f6a1b7c80', null, 'gone-2', yes)).toBe('not-allowed');
    lead.hear(away);
    // Written later by a computer that was off, the agent's own record of this group changes nothing.
    clock += 1000; emit(lead.own, ++clock, buildChatGroupPut(made.id, { title: 'Harbour walk', chats: ['telegram:1', 'telegram:2'] }) as never, 'm_c');
    expect([lead.placements.groups(), away.placements.groups(), [...away.tree()]]).toEqual([[], [], places]);
    // A new group with two of its chats would be the same group again; with one it is another.
    expect(await lead.placements.makeGroup({ title: 'Walks', chats: ['telegram:1', 'telegram:2', 'telegram:5'] })).toEqual({ ok: false, reason: 'chats-refused', chats: [{ chat: 'telegram:1', reason: 'owner-decided' }, { chat: 'telegram:2', reason: 'owner-decided' }] });
    expect((await lead.placements.makeGroup({ title: 'Tides', chats: ['telegram:1', 'telegram:5'] })).ok).toBe(true);
    // Undo brings back the title and exactly the chats, as the agent's group it was; sent again it is still undone.
    for (let sent = 0; sent < 2; sent++) expect(await owner(away).ownerUndoes('gone-1', yes)).toBe('saved');
    expect(away.placements.groups()).toEqual(before);
    // Not once something newer decided it: one of its chats stands in another group by now.
    expect(await owner(away).ownerGroup(made.id, null, 'gone-3', yes)).toBe('saved');
    away.hear(lead);
    expect(await owner(away).ownerUndoes('gone-3', yes)).toBe('changed');
  });

  it('Undo of a removal brings back what stands without it, a late record of the agent included; where the agent had removed the group too, nothing is written', async () => {
    const lead = machine('m_a'), away = machine('m_b', {}, false);
    const made = await lead.placements.makeGroup({ title: 'Harbour walk', chats: ['telegram:1', 'telegram:2', 'telegram:3'] }), second = await lead.placements.makeGroup({ title: 'Tides', chats: ['telegram:5', 'telegram:6'] });
    if (!made.ok || !second.ok) throw new Error('no group');
    away.hear(lead);
    expect(await owner(away).ownerGroup(made.id, null, 'gone-1', yes)).toBe('saved');
    clock += 1000; emit(lead.own, ++clock, buildChatGroupPut(made.id, { title: 'Harbour path', chats: ['telegram:1', 'telegram:2'] }) as never, 'm_c');
    // The agent takes back its other group, and the owner removes it before their machine has heard of that.
    expect((await lead.placements.removeGroup(second.id)).ok).toBe(true);
    expect(await owner(away).ownerGroup(second.id, null, 'gone-2', yes)).toBe('saved');
    away.hear(lead);
    expect(away.placements.groups()).toEqual([]);
    expect(await owner(away).ownerUndoes('gone-1', yes)).toBe('saved');
    const back = [{ id: made.id, title: 'Harbour path', chats: ['telegram:1', 'telegram:2'], place: null }], written = away.own.length;
    expect(away.placements.groups()).toEqual(back);
    expect(await owner(away).ownerUndoes('gone-2', yes)).toBe('changed');
    expect([away.own.length, away.placements.groups()]).toEqual([written, back]);
  });

  it('makes a group like one the owner removed only with a reason, and refuses a hidden chat with one too', async () => {
    const hidden = new Set<string>(), m = machine('m_a', { mayShow: (chat) => !hidden.has(chat) });
    const make = m.placements.makeGroup.bind(m.placements) as (group: { title: string; chats: string[] }, why?: string) => ReturnType<typeof m.placements.makeGroup>;
    const made = await make({ title: 'Harbour walk', chats: ['telegram:1', 'telegram:2'] }), again = { title: 'Walks', chats: ['telegram:1', 'telegram:2'] }, why = 'The owner asked for it again.';
    if (!made.ok) throw new Error(made.reason);
    expect(await owner(m).ownerGroup(made.id, null, 'gone-1', yes)).toBe('saved');
    expect(await make(again)).toEqual({ ok: false, reason: 'chats-refused', chats: again.chats.map((chat) => ({ chat, reason: 'owner-decided' })) });
    hidden.add('telegram:2');
    expect(await make(again, why)).toEqual({ ok: false, reason: 'chats-refused', chats: [{ chat: 'telegram:2', reason: 'not-visible' }] });
    hidden.clear();
    expect((await make(again, why)).ok).toBe(true);
    expect(m.placements.groups()!.map((g) => [g.title, g.chats])).toEqual([['Walks', again.chats]]);
  });

  it('a removed group made of a place, or one the owner made, comes back only by the owner', async () => {
    const m = machine('m_a');
    const made = await m.placements.makeGroup({ title: 'Old garage', place: 'telegram:4' });
    if (!made.ok) throw new Error(made.reason);
    expect(await owner(m).ownerGroup(made.id, null, 'gone-1', yes)).toBe('saved');
    expect(await m.placements.makeGroup({ title: 'Garage', place: 'telegram:4' })).toEqual({ ok: false, reason: 'chats-refused', chats: [{ chat: 'telegram:4', reason: 'owner-decided' }] });
    expect(await owner(m).ownerUndoes('gone-1', yes)).toBe('saved');
    expect(m.placements.groups()).toEqual([{ id: made.id, title: 'Old garage', chats: null, place: 'telegram:4' }]);
    expect(await owner(m).ownerGroup(null, 'Boat trip', 'make-1', yes)).toBe('saved');
    const id = owner(m).ownerSaved('make-1')!.group, mine = () => m.placements.groups()!.filter((g) => g.id === id);
    expect(await owner(m).ownerPlaces('telegram:7', into(id), 'in-1', yes)).toBe('saved');
    const before = mine();
    expect(await owner(m).ownerGroup(id, null, 'gone-2', yes)).toBe('saved');
    expect([mine(), m.tree().get('telegram:7')?.parentConversationKey]).toEqual([[], null]);
    expect(await owner(m).ownerUndoes('gone-2', yes)).toBe('saved');
    expect(mine()).toEqual(before);
    // Only a move and a removal can be taken back, not the making of a group.
    expect(await owner(m).ownerUndoes('make-1', yes)).toBe('changed');
  });

  it('a chat that may not be shown is not placed, is no place for another, and is not named or counted', async () => {
    let hidden = new Set(['telegram:2']);
    const m = machine('m_a', { mayShow: (chat) => !hidden.has(chat) });
    expect(said(await m.placements.place('garden', [row('telegram:2'), row('telegram:3', 'telegram:2'), row('telegram:1')], false))).toEqual(['not-visible', 'not-visible', 'placed']);
    expect(m.own).toHaveLength(1);
    hidden = new Set();
    await m.placements.place('garden', [row('telegram:2'), row('telegram:3', 'telegram:2')], false);
    hidden = new Set(['telegram:2']);
    expect(m.placements.batches()).toEqual([{ batch: 'garden', placed: 2 }]);
    expect(await m.placements.undo('garden', 'telegram:2')).toEqual(await m.placements.undo('garden', 'telegram:99').then((r) => ({ ...r, rows: [{ chat: 'telegram:2', result: 'skipped', reason: 'changed-meanwhile' }] })));
    expect(await m.placements.undo('garden', null)).toEqual({ ok: true, rows: [{ chat: 'telegram:1', result: 'taken-back' }, { chat: 'telegram:3', result: 'taken-back' }], more: false });
    expect(m.tree().size).toBe(0);
  });
});
