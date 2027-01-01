/**
 * Chat placements: the agent puts a chat under its project in the Chief of Staff tree, in batches it can take back.
 *
 * Three rules hold everywhere here:
 *  - A decision wins. The agent places only a chat whose whole history holds no decision (an owner move or removal, a
 *    binding), and treeWinners lets any decision win over a placement, also one that arrives later from another machine.
 *  - What cannot be read is skipped with its reason, never guessed.
 *  - Taking back touches only a placement that is still the current one, and it is remembered: the same row placed again
 *    is skipped.
 *
 * No binding, no project and no right to read a chat comes from a placement. Readers check each chat as before, and a
 * chat that may not be shown is neither placed, nor a place, nor named or counted in an answer.
 */
import crypto from 'node:crypto';
import {
  buildGroupChange, buildChatGroupPut, buildChatGroupUndo, buildTreePut, buildTreeTombstone, chatGroupMembers, chatGroupRecords, foldBindingState, foldChatGroups, groupsOwnerRemoved, inProject, isValidConversationKey, latestGroups, treeNoPersonFound, treePlacementFields, treeWinners,
  TREE_IMPORT_BASES, TREE_IMPORT_BATCH_RE, TREE_IMPORT_KINDS, TREE_MEMORY_MAX,
  type ChatGroup, type ChatGroupInput, type ChatTree, type TreeImportBasis, type TreeImportKind, type TreeNoPersonFound, type TreeWinner, type UnionEntry,
} from './ChiefOfStaffStore.js';

/** Rows in one request. The journal takes a burst of 100 records a second, so a batch never outruns it. */
export const PLACEMENT_ROWS_MAX = 50;

export interface PlacementRow { chat: string; parent: string | null; kind: TreeImportKind; basis: TreeImportBasis; noPersonFound?: TreeNoPersonFound }
export type PlacementSkip =
  | 'already-placed' | 'owner-decided' | 'owner-change-waiting' | 'taken-back-before' | 'is-project' | 'is-root'
  | 'not-visible' | 'parent-not-in-a-project' | 'parent-needed' | 'loop' | 'twice' | 'changed-meanwhile' | 'not-written';
export type PlacementOutcome = { chat: string; result: 'placed' | 'would-place' | 'taken-back' } | { chat: string; result: 'skipped'; reason: PlacementSkip };
export type PlacementBlock =
  | 'chief-of-staff-off' | 'not-this-machine' | 'history-unreadable' | 'projects-unreadable' | 'owner-changes-unreadable' | 'visibility-unreadable' | 'machines-unreadable';
/** `olderMachines` names the machines that answer now and do not know placements yet: they show the chat there, and read the record in full after their update. */
export type PlacementResult = { ok: true; rows: PlacementOutcome[]; olderMachines?: string[] } | { ok: false; reason: PlacementBlock };

export type GroupSkip = 'not-visible' | 'is-root' | 'is-project' | 'in-a-project' | 'owner-decided' | 'owner-change-waiting' | 'in-another-group';
export type GroupResult = { ok: true; id: string } | { ok: false; reason: PlacementBlock | 'no-such-group' | 'not-written' }
  | { ok: false; reason: 'chats-refused'; chats: Array<{ chat: string; reason: GroupSkip }> };

/** A strict read of the request: null when any row is malformed, so a batch is never placed in part by mistake. */
export function parsePlacementRows(raw: unknown, now = Date.now()): PlacementRow[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > PLACEMENT_ROWS_MAX) return null;
  const rows: PlacementRow[] = [];
  for (const v of raw) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const { chat, parent, kind, basis, noPersonFound, ...rest } = v as Record<string, unknown>;
    if (Object.keys(rest).length || !isValidConversationKey(chat) || !(parent === null || isValidConversationKey(parent))) return null;
    if (!(TREE_IMPORT_KINDS as readonly unknown[]).includes(kind) || !(TREE_IMPORT_BASES as readonly unknown[]).includes(basis)) return null;
    const none = noPersonFound === undefined ? undefined : treeNoPersonFound(noPersonFound);
    if (none === null || (none && Date.parse(none.checkedAt) > now)) return null;
    rows.push({ chat, parent: parent as string | null, kind: kind as TreeImportKind, basis: basis as TreeImportBasis, ...(none ? { noPersonFound: none } : {}) });
  }
  return rows;
}
export const isPlacementBatch = (v: unknown): v is string => typeof v === 'string' && TREE_IMPORT_BATCH_RE.test(v);

export interface PlacementPlanInput {
  history: ReadonlyMap<string, TreeWinner>;
  projects: ReadonlySet<string>;
  /** A project's own chat → the chat of the project the registry puts it under. */
  projectParents: ReadonlyMap<string, string>;
  root: string | null;
  /** Chats an owner change names that is saved but not yet carried out, or that the shared graph holds. */
  ownerChoices: ReadonlySet<string>;
  /** One made of a place takes chats under that place; one that lists its chats takes none. */
  groups: readonly ChatGroup[];
  mayShow(chat: string): boolean;
}

/** A chat that already stands where the row puts it takes a later reading of who wrote there; nothing else of it changes. */
function readAnew(row: PlacementRow, held: TreeWinner): boolean {
  const had = treePlacementFields(held.data).noPersonFound;
  return !!row.noPersonFound && (held.data.parentConversationKey ?? null) === row.parent && (!had || had.checkedAt < row.noPersonFound.checkedAt);
}

/** Why this row may not be placed, or null. `parents` holds the current parents and those placed earlier in the batch. */
function refusal(row: PlacementRow, input: PlacementPlanInput, parents: ReadonlyMap<string, string | null>): PlacementSkip | null {
  if (!input.mayShow(row.chat)) return 'not-visible';
  if (row.chat === input.root) return 'is-root';
  // A project's own chat goes only where the registry says the project belongs. It stays a project of its own.
  const project = input.projects.has(row.chat);
  if (project && (row.parent === null || input.projectParents.get(row.chat) !== row.parent)) return 'is-project';
  const held = input.history.get(row.chat);
  if (held?.decided) return 'owner-decided';
  if (input.ownerChoices.has(row.chat)) return 'owner-change-waiting';
  if (held && held.data.op !== 'delete' && !readAnew(row, held)) return 'already-placed';
  if (held && treePlacementFields(held.data).undoneParents?.includes(row.parent)) return 'taken-back-before';
  if (row.parent === null) return row.kind === 'project' ? 'parent-needed' : null;
  const seen = new Set<string>();
  let inProject = false, inPlace = false;
  for (let at: string | null = row.parent; at !== null; at = parents.get(at) ?? null) {
    if (!input.mayShow(at)) return 'not-visible';
    if (at === row.chat || seen.has(at)) return 'loop';
    if (input.projects.has(at)) {
      // Any other chat is done here. For a project the way goes on to the top: a circle can close above the first one.
      if (!project) return null;
      inProject = true;
    }
    inPlace ||= !project && input.groups.some((group) => group.place === at);
    seen.add(at);
  }
  return inProject || inPlace ? null : 'parent-not-in-a-project';
}

/** Which rows to place now. A row may stand under one placed by an earlier or later row of the same batch. */
export function planPlacements(rows: readonly PlacementRow[], input: PlacementPlanInput): { place: PlacementRow[]; skipped: Map<string, PlacementSkip> } {
  const parents = new Map<string, string | null>();
  for (const [key, w] of input.history) if (w.data.op !== 'delete') parents.set(key, typeof w.data.parentConversationKey === 'string' ? w.data.parentConversationKey : null);
  const skipped = new Map<string, PlacementSkip>(), place: PlacementRow[] = [];
  const count = new Map<string, number>();
  for (const r of rows) count.set(r.chat, (count.get(r.chat) ?? 0) + 1);
  let open = rows.filter((r) => { if (count.get(r.chat)! > 1) { skipped.set(r.chat, 'twice'); return false; } return true; });
  for (let moved = true; moved;) {
    moved = false;
    const later: PlacementRow[] = [];
    for (const row of open) {
      const why = refusal(row, input, parents);
      if (why === null) { place.push(row); parents.set(row.chat, row.parent); skipped.delete(row.chat); moved = true; }
      else { skipped.set(row.chat, why); if (why === 'parent-not-in-a-project') later.push(row); }
    }
    open = later;
  }
  return { place, skipped };
}

export interface ChatPlacementsDeps {
  enabled(): boolean;
  holdsLease(): boolean;
  emit(recordKey: string, build: ReturnType<typeof buildTreePut>): { outcome: string; seq?: number };
  /** Every tree record this machine can see, archives and peers included; null when any part could not be read. */
  loadComplete(): UnionEntry[] | null;
  awaitDurable?(seq: number): Promise<void>;
  root(): string | null;
  now(): number;
}
/** What only the server knows once it runs; without it nothing is placed. */
export interface ChatPlacementsServer {
  ownerChoices(): Promise<ReadonlySet<string> | null>;
  /** Machines that answer now and whose version does not read placements yet; null when the list could not be read. */
  machinesWithout(): string[] | null;
  /** Conversations of the projects in the registry; null when it could not be read. */
  registryProjects(): ReadonlySet<string> | null;
  /** projectParentChats over the same registry; null when it could not be read. */
  projectParents(): ReadonlyMap<string, string> | null;
  /** The same rule every list asks before it shows a chat. Throws when it cannot be read. */
  mayShow(chat: string): boolean;
}

const ownerIntentId = (intentId: string): string => crypto.createHash('sha256').update(intentId).digest('hex');
/** The same change sent twice makes the same group. */
const ownerGroupId = (intent: string): string => `${intent.slice(0, 8)}-${intent.slice(8, 12)}-${intent.slice(12, 16)}-${intent.slice(16, 20)}-${intent.slice(20, 32)}`;
export const NEW_GROUP_TITLE = 'New group';

/** `not-allowed`: it may not stand there, or no longer may be saved. `changed`: something newer decided that chat's place. */
export type OwnerSave = 'saved' | 'not-allowed' | 'changed' | 'not-written';
/** A change of the owner that is in the list: a move, or a group made, named or (`title` null) removed. `current`: nothing newer decided the chat's place, or the group. */
export type OwnerSaved = { chat: string; parent: string | null; group: string | null; takenBack: boolean; current: boolean } | { chat: null; group: string; title: string | null; takenBack: boolean; current: boolean };
type Winners = ReadonlyMap<string, TreeWinner>;
const parentOf = (w: TreeWinner | undefined): string | null => w && w.data.op !== 'delete' && typeof w.data.parentConversationKey === 'string' ? w.data.parentConversationKey : null;
/** Would the chat then stand somewhere under itself? */
function loops(chat: string, parent: string | null, winners: Winners): boolean {
  const seen = new Set<string>();
  for (let at = parent; at !== null && !seen.has(at); at = parentOf(winners.get(at))) { if (at === chat) return true; seen.add(at); }
  return false;
}

export class ChatPlacements {
  private server: ChatPlacementsServer | null = null;
  private tail: Promise<unknown> = Promise.resolve();
  private lastSeq: number | undefined;
  constructor(private readonly d: ChatPlacementsDeps) {}
  connect(server: ChatPlacementsServer): void { this.server = server; }

  /** One writer at a time: a second batch sees what the first one wrote. */
  private serial<T>(run: () => Promise<T>): Promise<T> {
    const next = this.tail.then(run, run);
    this.tail = next.catch(() => undefined); // @silent-fallback-ok: the caller holds `next` and gets the error; only the queue goes on
    return next;
  }

  private async read(): Promise<(PlacementPlanInput & { olderMachines: string[]; ownerRemoved: ChatGroup[] }) | Extract<PlacementResult, { ok: false }>> {
    if (!this.d.enabled()) return { ok: false, reason: 'chief-of-staff-off' };
    if (!this.d.holdsLease()) return { ok: false, reason: 'not-this-machine' };
    const olderMachines = this.server?.machinesWithout() ?? null;
    if (!olderMachines) return { ok: false, reason: 'machines-unreadable' };
    const ownerChoices = await this.server!.ownerChoices();
    if (!ownerChoices) return { ok: false, reason: 'owner-changes-unreadable' };
    const union = this.d.loadComplete();
    if (!union) return { ok: false, reason: 'history-unreadable' };
    const registry = this.server!.registryProjects(), projectParents = this.server!.projectParents();
    if (!registry || !projectParents) return { ok: false, reason: 'projects-unreadable' };
    const projects = new Set(registry);
    for (const [key, b] of foldBindingState(union)) if (b.binding && b.confirmed && !b.closed) projects.add(key);
    return { olderMachines, groups: foldChatGroups(union), ownerRemoved: groupsOwnerRemoved(union), history: treeWinners(union), projects, projectParents, root: this.d.root(), ownerChoices, mayShow: (chat) => this.server!.mayShow(chat) };
  }

  /** Which chats an answer may name; null when that cannot be read. A chat whose own check fails is not named. */
  private shown(): ((chat: string) => boolean) | null {
    const server = this.server;
    return server && ((chat) => { try { return server.mayShow(chat); } catch { return false; } }); // @silent-fallback-ok: not named in the answer, still taken back
  }

  /** Hand one record to the journal; `saved` waits once for the last of them. */
  private write(chat: string, build: ReturnType<typeof buildTreePut>): boolean {
    try {
      const r = this.d.emit(chat, build);
      if (r.outcome !== 'emitted' && r.outcome !== 'accepted') return false;
      this.lastSeq = r.seq ?? this.lastSeq;
      return true;
    } catch { return false; } // @silent-fallback-ok: the row is answered as not-written and the caller sends it again
  }
  private async saved(): Promise<boolean> {
    try { if (this.lastSeq !== undefined) await this.d.awaitDurable?.(this.lastSeq); return true; }
    catch { return false; } // @silent-fallback-ok: every row of the request is answered as not-written; sent again, a row that was saved after all is already-placed
  }
  private async settled(rows: PlacementOutcome[]): Promise<PlacementOutcome[]> {
    return await this.saved() ? rows : rows.map((r) => r.result === 'skipped' ? r : { chat: r.chat, result: 'skipped', reason: 'not-written' });
  }

  place(batch: string, rows: readonly PlacementRow[], preview: boolean): Promise<PlacementResult> {
    return this.serial(async () => {
      const input = await this.read();
      if ('ok' in input) return input;
      let plan: ReturnType<typeof planPlacements>;
      try { plan = planPlacements(rows, input); } catch { return { ok: false, reason: 'visibility-unreadable' }; } // @silent-fallback-ok: the batch is refused with its reason
      const done = new Map<string, PlacementOutcome>();
      // The chat of an ended project can have no place of its own.
      const parents = new Set([...input.projects, ...input.groups.flatMap((group) => group.place ?? [])]);
      for (const [chat, w] of input.history) if (w.data.op !== 'delete') parents.add(chat);
      for (const row of plan.place) {
        // A row whose parent was not written stays out too, so no chat hangs under one that has no place.
        const written = row.parent === null || parents.has(row.parent);
        const held = input.history.get(row.chat)?.data, had = treePlacementFields(held ?? {}), undoneParents = had.undoneParents;
        // Read anew, a chat stays in its first batch, with its first kind and basis.
        const first = held && held.op !== 'delete' ? had : {};
        const ok = written && (preview || this.write(row.chat, buildTreePut(row.chat, row.parent, undefined, {
          importBatch: first.importBatch ?? batch, importKind: first.importKind ?? row.kind, importBasis: first.importBasis ?? row.basis,
          ...(row.noPersonFound ? { noPersonFound: row.noPersonFound } : {}), ...(undoneParents?.length ? { undoneParents } : {}) })));
        if (ok) parents.add(row.chat);
        done.set(row.chat, ok ? { chat: row.chat, result: preview ? 'would-place' : 'placed' } : { chat: row.chat, result: 'skipped', reason: 'not-written' });
      }
      const out = rows.map((r): PlacementOutcome => done.get(r.chat) ?? { chat: r.chat, result: 'skipped', reason: plan.skipped.get(r.chat)! });
      return { ok: true, rows: preview ? out : await this.settled(out), ...(input.olderMachines.length ? { olderMachines: input.olderMachines } : {}) };
    });
  }

  /** Take back one chat of a batch, or every chat of it, at most PLACEMENT_ROWS_MAX in one call; `more` says that some are left. */
  undo(batch: string, chat: string | null): Promise<PlacementResult & { more?: boolean }> {
    return this.serial(async () => {
      if (!this.d.enabled()) return { ok: false, reason: 'chief-of-staff-off' };
      if (!this.d.holdsLease()) return { ok: false, reason: 'not-this-machine' };
      const union = this.d.loadComplete();
      if (!union) return { ok: false, reason: 'history-unreadable' };
      const shown = this.shown();
      if (!shown) return { ok: false, reason: 'visibility-unreadable' };
      const mine = [...treeWinners(union)].filter(([key, w]) => !w.decided && w.data.op !== 'delete' && treePlacementFields(w.data).importBatch === batch && (chat === null || key === chat));
      if (chat !== null && (!mine.length || !shown(chat))) return { ok: true, rows: [{ chat, result: 'skipped', reason: 'changed-meanwhile' }] };
      const rows: PlacementOutcome[] = [];
      for (const [key, w] of mine.slice(0, PLACEMENT_ROWS_MAX)) {
        const parent = typeof w.data.parentConversationKey === 'string' ? w.data.parentConversationKey : null;
        const undoneParents = [...(treePlacementFields(w.data).undoneParents ?? []), parent].slice(-TREE_MEMORY_MAX);
        const ok = this.write(key, buildTreeTombstone(key, new Date(this.d.now()).toISOString(), { importBatch: batch, undoneParents }));
        rows.push(ok ? { chat: key, result: 'taken-back' } : { chat: key, result: 'skipped', reason: 'not-written' });
      }
      return { ok: true, rows: (await this.settled(rows)).filter((r) => shown(r.chat)), more: mine.length > PLACEMENT_ROWS_MAX };
    });
  }

  /**
   * The owner moved or removed a chat himself: the tree takes the new place at once, also while the shared graph cannot.
   * `intentId` is the id of the very change he made, so the same change arriving again is written only once. `madeAt` is
   * its time: treeWinners goes by it, so a change that arrives late never undoes a newer one. `parent` is null when he
   * removed the chat from its place. False when it could not be written; the change itself stays saved.
   */
  ownerMoved(chat: string, parent: string | null, intentId: string, madeAt: string): Promise<boolean> {
    const made = Date.parse(madeAt);
    return this.serial(async () => made > 0 && await this.putOwnerPlace(chat, { parent, group: null }, intentId, made, () => true) === 'saved');
  }
  private async putOwnerPlace(chat: string, to: { parent: string | null; group: string | null }, intentId: string, made: number | null, may: () => boolean): Promise<OwnerSave> {
    if (!this.d.enabled() || !isValidConversationKey(chat) || chat === this.d.root()) return 'not-allowed';
    const union = this.d.loadComplete();
    if (!union) return 'not-written';
    const ownerIntent = ownerIntentId(intentId);
    if (union.some((e) => e.data.recordType === 'tree' && e.data.recordKey === chat && treePlacementFields(e.data).ownerIntent === ownerIntent)) return 'saved';
    const winners = treeWinners(union), group = to.group === null ? null : chatGroupRecords(union).get(to.group), held = winners.get(chat);
    if (group === undefined) return 'not-allowed';
    const parent = group && 'place' in group ? group.place : to.parent;
    if (loops(chat, parent, winners) || !may()) return 'not-allowed';
    // Made now, it is newer than all they see, also than a move saved by a machine whose clock is ahead.
    const decidedAt = made ?? Math.max(this.d.now(), held?.decided ? held.at + 1 : 0);
    return this.write(chat, buildTreePut(chat, parent, undefined, { ownerIntent, decidedAt, ...(to.group === null ? {} : { inGroup: to.group }) })) && await this.saved() ? 'saved' : 'not-written';
  }

  /*
   * The owner's own Move, Undo and New group, written straight into this list. As with ownerMoved, any machine takes
   * them, leading or not: each writes its own part of the list, and the others fetch it. `may` is asked again right
   * before the write.
   */
  ownerPlaces(chat: string, to: { parent: string | null; group: string | null }, intentId: string, may: () => boolean): Promise<OwnerSave> {
    return this.serial(() => this.putOwnerPlace(chat, to, intentId, null, may));
  }
  /** What stands without that change stands again: the place before the move, or the removed group. Not once the owner decided it anew, nor when no group would stand. */
  ownerUndoes(intentId: string, may: () => boolean): Promise<OwnerSave> {
    return this.serial(async (): Promise<OwnerSave> => {
      const union = this.d.loadComplete(), saved = this.ownerSaved(intentId, union);
      if (!union || saved === null) return 'not-written';
      if (!saved || saved.chat === null && saved.title !== null) return 'changed';
      if (saved.takenBack) return 'saved';
      if (saved.chat === null) {
        // The withdrawal is later than every record seen, so an explained removal of this group no longer counts either.
        const was = foldChatGroups(union.filter(({ data }) => treePlacementFields(data).ownerIntent !== ownerIntentId(intentId)
          && (data.recordKey !== `chat-group:${saved.group}` || !data.groupRemovalWhy))).find((g) => g.id === saved.group);
        // Another group that took one of its chats meanwhile is newer too.
        if (!saved.current || !was || foldChatGroups(union).some((g) => g.chats?.some((c) => was.chats?.includes(c)) || g.place !== null && g.place === was.place)) return 'changed';
        if (!may()) return 'not-allowed';
        return this.write(`chat-group:${was.id}`, buildChatGroupUndo(was.id, ownerIntentId(intentId))) && await this.saved() ? 'saved' : 'not-written';
      }
      const { chat } = saved, withdraws = ownerIntentId(intentId);
      const before = treeWinners(union.filter((e) => treePlacementFields(e.data).ownerIntent !== withdraws));
      if (!saved.current || loops(chat, parentOf(before.get(chat)), before)) return 'changed';
      if (!may()) return 'not-allowed';
      return this.write(chat, buildTreeTombstone(chat, new Date(this.d.now()).toISOString(), { withdraws })) && await this.saved() ? 'saved' : 'not-written';
    });
  }
  /** A new group, still empty, or (`id`) another title for one that stands; null removes it, and its chats stay where they are. */
  ownerGroup(id: string | null, title: string | null, intentId: string, may: () => boolean): Promise<OwnerSave> {
    return this.serial(async (): Promise<OwnerSave> => {
      if (!this.d.enabled()) return 'not-allowed';
      const union = this.d.loadComplete();
      if (!union) return 'not-written';
      const ownerIntent = ownerIntentId(intentId);
      if (union.some((e) => e.data.recordType === 'chat-group' && treePlacementFields(e.data).ownerIntent === ownerIntent)) return 'saved';
      const held = id === null ? { chats: [] } : chatGroupRecords(union).get(id), key = id ?? ownerGroupId(ownerIntent);
      if (!held || !may()) return 'not-allowed';
      const group = title === null ? null : 'place' in held ? { title, place: held.place } : { title, chats: held.chats };
      return this.write(`chat-group:${key}`, buildChatGroupPut(key, group, ownerIntent)) && await this.saved() ? 'saved' : 'not-written';
    });
  }
  /** What the list holds of the owner's change with this id: undefined when nothing, null when it could not be read. */
  ownerSaved(intentId: string, union = this.d.loadComplete()): OwnerSaved | undefined | null {
    if (!union) return null;
    const intent = ownerIntentId(intentId), held = union.find((e) => treePlacementFields(e.data).ownerIntent === intent)?.data;
    if (held?.recordType === 'chat-group') {
      const rows = union.filter((e) => e.data.recordType === 'chat-group' && e.data.recordKey === held.recordKey);
      return { chat: null, group: String(held.recordKey).slice('chat-group:'.length), title: held.groupRemoved === true ? null : String(held.groupTitle),
        takenBack: rows.some((e) => treePlacementFields(e.data).withdraws === intent), current: treePlacementFields(latestGroups(union, true).get(String(held.recordKey))?.data ?? {}).ownerIntent === intent };
    }
    if (held?.recordType !== 'tree' || !isValidConversationKey(held.recordKey)) return undefined;
    const chat = held.recordKey as string, winner = treeWinners(union).get(chat);
    return { chat, parent: typeof held.parentConversationKey === 'string' ? held.parentConversationKey : null, group: treePlacementFields(held).inGroup ?? null,
      takenBack: union.some((e) => e.data.recordKey === chat && treePlacementFields(e.data).withdraws === intent), current: !!winner && treePlacementFields(winner.data).ownerIntent === intent };
  }

  /** The owner took a change back, or it was refused: it counts as never made, and what stood before stands again. False when the tree still shows it. */
  ownerCanceled(intentId: string): Promise<boolean> {
    return this.serial(async () => {
      const union = this.d.loadComplete();
      if (!union) return false;
      const withdraws = ownerIntentId(intentId);
      const tree = union.filter((e) => e.data.recordType === 'tree').map((e) => ({ chat: e.data.recordKey, fields: treePlacementFields(e.data) }));
      const moved = tree.find(({ fields }) => fields.ownerIntent === withdraws)?.chat;
      if (!isValidConversationKey(moved) || tree.some(({ fields }) => fields.withdraws === withdraws)) return true;
      return this.write(moved as string, buildTreeTombstone(moved as string, new Date(this.d.now()).toISOString(), { withdraws })) && await this.saved();
    });
  }

  /**
   * A new group. All its chats are taken or none, each refused one named with its reason. The same group sent again keeps
   * its id. A place may be a project's chat: the group then waits, and shows once that project has ended.
   * Like a group the owner removed, it is first refused. Whether it is the same one again only the agent can judge: with
   * `why` it is made. Every other reason stands.
   */
  makeGroup(group: ChatGroupInput, why?: string): Promise<GroupResult> {
    return this.serial(async (): Promise<GroupResult> => {
      const input = await this.read();
      if ('ok' in input) return input;
      const parents = new Map<string, string | null>();
      for (const [key, w] of input.history) if (w.data.op !== 'delete') parents.set(key, typeof w.data.parentConversationKey === 'string' ? w.data.parentConversationKey : null);
      const tree: ChatTree = { parents, projects: input.projects, root: input.root }, list = 'chats' in group;
      const same = input.groups.find((g) => g.title === group.title && (list ? g.chats?.length === group.chats.length && group.chats.every((c) => g.chats!.includes(c)) : g.place === group.place));
      if (same) return { ok: true, id: same.id };
      const taken = new Set(input.groups.flatMap((g) => [...chatGroupMembers(g, tree), ...(g.place === null ? [] : [g.place])]));
      // Two chats of a group the owner removed, or its place: that would bring the group back by another way.
      const members = list ? group.chats : chatGroupMembers({ id: '', title: '', chats: null, place: group.place }, tree);
      const removed = new Set((why ? [] : input.ownerRemoved).flatMap((g) => {
        const both = chatGroupMembers(g, tree).filter((c) => members.includes(c));
        return list ? (both.length > 1 ? both : []) : both.length > 1 || g.place === group.place ? [group.place] : [];
      }));
      const skip = (chat: string): GroupSkip | null => !input.mayShow(chat) ? 'not-visible' : removed.has(chat) ? 'owner-decided' : chat === input.root ? 'is-root'
        : taken.has(chat) ? 'in-another-group' : !list ? null : input.projects.has(chat) ? 'is-project' : inProject(chat, tree) ? 'in-a-project'
        : input.history.get(chat)?.decided ? 'owner-decided' : input.ownerChoices.has(chat) ? 'owner-change-waiting' : null;
      let chats: Array<{ chat: string; reason: GroupSkip }>;
      try { chats = (list ? group.chats : [group.place]).flatMap((chat) => { const reason = skip(chat); return reason ? [{ chat, reason }] : []; }); }
      catch { return { ok: false, reason: 'visibility-unreadable' }; } // @silent-fallback-ok: the group is refused with its reason
      if (chats.length) return { ok: false, reason: 'chats-refused', chats };
      const id = crypto.randomUUID();
      return this.write(`chat-group:${id}`, buildChatGroupPut(id, group)) && await this.saved() ? { ok: true, id } : { ok: false, reason: 'not-written' };
    });
  }

  /** The agent explains a removal of an owner's group. The explanation never represents an owner tap. */
  removeGroup(id: string, why?: string): Promise<GroupResult> {
    return this.serial(async (): Promise<GroupResult> => {
      if (!this.d.enabled()) return { ok: false, reason: 'chief-of-staff-off' };
      if (!this.d.holdsLease()) return { ok: false, reason: 'not-this-machine' };
      const groups = this.groups();
      if (!groups) return { ok: false, reason: 'history-unreadable' };
      const group = groups.find((g) => g.id === id);
      if (!group || (group.owner && why && !group.title)) return { ok: false, reason: 'no-such-group' };
      if (group.owner && (!why || why.trim().length < 8)) return { ok: false, reason: 'chats-refused', chats: (group.chats ?? []).map((chat) => ({ chat, reason: 'owner-decided' as const })) };
      const build = group.owner && why ? buildGroupChange(id, { groupRemovalWhy: why.trim() }) : buildChatGroupPut(id, null);
      return this.write(`chat-group:${id}`, build) && await this.saved() ? { ok: true, id } : { ok: false, reason: 'not-written' };
    });
  }

  /** Restore only the agent's current explained removal, under the original id. */
  restoreGroup(id: string): Promise<GroupResult> {
    return this.serial(async (): Promise<GroupResult> => {
      if (!this.d.enabled()) return { ok: false, reason: 'chief-of-staff-off' };
      if (!this.d.holdsLease()) return { ok: false, reason: 'not-this-machine' };
      const union = this.d.loadComplete();
      if (!union || !this.server) return { ok: false, reason: 'history-unreadable' };
      const key = `chat-group:${id}`, last = latestGroups(union, false).get(key);
      if (!last?.data.groupRemovalWhy) return { ok: false, reason: 'no-such-group' };
      const before = union.filter(({ data }) => data.recordKey !== key || !data.groupRemovalWhy);
      const original = chatGroupRecords(before).get(id);
      const prior = foldChatGroups(before), group = prior.find((g) => g.id === id);
      if (!original || !group?.owner || !this.visibleGroups(prior)?.find((g) => g.id === id)?.title) return { ok: false, reason: 'no-such-group' };
      if (foldChatGroups(union).some((g) => g.chats?.some((c) => group.chats?.includes(c)) || g.place !== null && g.place === group.place))
        return { ok: false, reason: 'chats-refused', chats: [] };
      // When only the membership was the owner's choice, replay the unfiltered agent definition.
      const build = original.owner ? buildGroupChange(id, { groupRestored: true }) : buildChatGroupPut(id, original);
      return this.write(key, build) && await this.saved() ? { ok: true, id } : { ok: false, reason: 'not-written' };
    });
  }

  /** The groups that stand; null when the history could not be read. A chat that may not be shown is not named, nor is a group whose place it is or, unless its title is the owner's, that has fewer than two others. */
  groups(): ChatGroup[] | null {
    const union = this.d.loadComplete();
    return union && this.visibleGroups(foldChatGroups(union));
  }

  private visibleGroups(groups: ChatGroup[]): ChatGroup[] | null {
    const shown = this.shown();
    return shown && groups.map((g) => {
      const chats = g.chats && g.chats.filter(shown), place = g.place !== null && shown(g.place) ? g.place : null;
      return { id: g.id, title: place !== null || (chats && (g.ownTitle || chats.length === g.chats!.length || chats.length > 1)) ? g.title : '', chats, place, ...(g.owner ? { owner: g.owner } : {}) };
    });
  }

  /** Each batch with the chats that still stand where it put them; null when the history could not be read. */
  batches(): Array<{ batch: string; placed: number }> | null {
    const union = this.d.loadComplete(), shown = this.shown();
    if (!union || !shown) return null;
    const out = new Map<string, number>();
    for (const [chat, w] of treeWinners(union)) {
      const batch = treePlacementFields(w.data).importBatch;
      if (batch && !w.decided && w.data.op !== 'delete' && shown(chat)) out.set(batch, (out.get(batch) ?? 0) + 1);
    }
    return [...out].sort(([a], [b]) => a.localeCompare(b)).map(([batch, placed]) => ({ batch, placed }));
  }
}
