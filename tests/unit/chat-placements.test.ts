/**
 * Chat placements (src/core/ChatPlacements.ts): the agent places chats in the Chief of Staff tree and takes them back;
 * what the owner chose or removed always wins, whatever order the records arrive in. Invented chats only.
 */
import { describe, it, expect } from 'vitest';
import { ChatPlacements, parsePlacementRows, type ChatPlacementsServer, type PlacementResult } from '../../src/core/ChatPlacements.js';
import { buildBindingPut, chiefOfStaffRecordStoreSchema, foldTreeState, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';

const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });
function emit(entries: UnionEntry[], physical: number, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null, origin = 'm_a') {
  const hlc: HlcTimestamp = { physical, logical: 0, node: origin };
  const data = build(hlc, origin); if (!data) return;
  const v = chiefOfStaffRecordStoreSchema.validate(data, ctx()); if (!v) return;
  entries.push({ data: { ...v, recordKey: data.recordKey, hlc, op: data.op, origin }, origin });
}

/** Machines that each hold their own records and see the others' once `sync` ran. */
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
