/**
 * Work front doors, stage 2b (docs/specs/work-front-doors.md §3): the pure links between the Chief of Staff,
 * the work board and the conversation graph. AgentServer wires these to the live stores; tests drive them
 * directly. Read-only: nothing here writes a graph event, a card or a binding.
 */
import { nodeKey, type ConversationRef } from './conversationGraph.js';

/**
 * A Chief of Staff conversation key ("telegram:<topic>" or "app:<key>") as a conversation-graph ref.
 * Telegram needs the agent's chat id; any other kind (e.g. Slack) has no ref here yet and is skipped by callers.
 */
export function cosConversationRef(key: string, telegramChatId: string): ConversationRef | null {
  const t = /^telegram:(\d+)$/.exec(key);
  if (t && telegramChatId) return { kind: 'conversation', platform: 'telegram', chatId: telegramChatId, topicId: Number(t[1]) };
  const a = /^app:([A-Za-z0-9_.:-]{1,200})$/.exec(key);
  if (a) return { kind: 'conversation', platform: 'app', conversationKey: a[1] };
  return null;
}

/** The slice of the work board this needs (WorkBoardService satisfies it). */
export interface BoardCardsReader {
  cardIds(): string[];
  view(id: string): { status: string; card: { created: boolean; projectKey: string | null; conversationKey: string } } | null;
}

/**
 * Each open card's own conversation and its project's conversation (spec §3.2), for the read model's
 * proposed list. Done, archived and removed cards drop off; a card with no project, or a project key with no
 * graph ref, is left out.
 */
export function cardPlacementsFromBoard(board: BoardCardsReader, telegramChatId: string, mayPresent: (conversationKey: string) => boolean = () => true): Array<{ card: ConversationRef; project: ConversationRef }> {
  const out: Array<{ card: ConversationRef; project: ConversationRef }> = [];
  for (const id of board.cardIds()) {
    const v = board.view(id);
    if (!v || !v.card.created || !v.card.projectKey || !mayPresent(v.card.conversationKey)) continue;
    if (v.status === 'done' || v.status === 'archived' || v.status === 'removed') continue;
    const project = cosConversationRef(v.card.projectKey, telegramChatId);
    if (!project) continue;
    out.push({ card: { kind: 'conversation', platform: 'app', conversationKey: v.card.conversationKey }, project });
  }
  return out;
}

/** The slice of the Chief of Staff loop this needs. */
export interface ProjectsReader {
  projectsSummary(): Array<{ conversationKey: string; title: string }>;
  tree(): Map<string, { conversationKey: string; parentConversationKey: string | null; importBatch?: string }>;
}

/** Each bound project as a ready-made Conversations suggestion: its conversation and its tree children. */
export function projectSuggestionSources(loop: ProjectsReader, telegramChatId: string): Array<{ key: string; ref: ConversationRef; title: string; children: Array<{ key: string; ref: ConversationRef; title: string }> }> {
  const tree = loop.tree();
  const out: Array<{ key: string; ref: ConversationRef; title: string; children: Array<{ key: string; ref: ConversationRef; title: string }> }> = [];
  for (const p of loop.projectsSummary()) {
    const ref = cosConversationRef(p.conversationKey, telegramChatId);
    if (!ref) continue;
    const children: Array<{ key: string; ref: ConversationRef; title: string }> = [];
    for (const n of tree.values()) {
      // A chat the agent placed itself is no suggestion of the owner's: it stays out of the group he may accept.
      if (n.parentConversationKey !== p.conversationKey || n.importBatch) continue;
      const c = cosConversationRef(n.conversationKey, telegramChatId);
      if (c) children.push({ key: nodeKey(c), ref: c, title: 'Conversation' });
    }
    out.push({ key: nodeKey(ref), ref, title: p.title, children });
  }
  return out;
}

/**
 * The Chief of Staff projects as the phone tree's Project labels (work-front-doors stage 2, "Mobile hierarchy
 * routes"): each project's conversation, title, and the conversation key the Work page uses ("telegram:<topic>",
 * "app:<key>"). A project whose conversation has no such key is left out.
 */
export function treeProjects(sources: Array<{ ref: ConversationRef; title: string }>): Array<{ ref: ConversationRef; title: string; conversationKey: string }> {
  const out: Array<{ ref: ConversationRef; title: string; conversationKey: string }> = [];
  for (const s of sources) {
    const r = s?.ref;
    const key = r?.platform === 'telegram' && Number.isSafeInteger(r.topicId) && r.topicId > 0 ? `telegram:${r.topicId}`
      : r?.platform === 'app' && typeof r.conversationKey === 'string' && r.conversationKey ? `app:${r.conversationKey}` : null;
    if (key && typeof s.title === 'string') out.push({ ref: r, title: s.title, conversationKey: key });
  }
  return out;
}

/** The slice of a projects-registry row this needs (an InitiativeTracker project satisfies it). */
export interface RegistryProjectRow { title?: unknown; description?: unknown; status?: unknown; kind?: unknown; telegramTopicId?: unknown; createdAt?: unknown; pausedAt?: unknown; updatedAt?: unknown; id?: unknown; parentProjectId?: unknown; links?: unknown }

/**
 * Whether a registry record is still open after the closings in the Chief of Staff's record. A closing ends ONE goal.
 * With one goal in the conversation it is that one; with several nobody can say which, so none is hidden (a goal the
 * closing names is marked completed in the registry itself, so after it). A goal that was finished before the closing
 * was no open goal then and does not count. A record made after the closing is a new start.
 */
export function openAfterClosing(projects: readonly RegistryProjectRow[], closed: ReadonlyMap<string, number>): (row: RegistryProjectRow) => boolean {
  const before = (row: RegistryProjectRow) => {
    const at = closed.get(`telegram:${registryTopicId(row.telegramTopicId)}`);
    return at !== undefined && Date.parse(String(row.createdAt)) <= at; // no readable date: a new start
  };
  const finishedBefore = (row: RegistryProjectRow) => row.status === 'completed' && Date.parse(String(row.updatedAt)) < closed.get(`telegram:${registryTopicId(row.telegramTopicId)}`)!;
  const goals = new Map<number | null, number>();
  for (const row of projects) if (row.status !== 'archived' && before(row) && !finishedBefore(row)) goals.set(registryTopicId(row.telegramTopicId), (goals.get(registryTopicId(row.telegramTopicId)) ?? 0) + 1);
  return (row) => !before(row) || (goals.get(registryTopicId(row.telegramTopicId)) ?? 0) > 1;
}

/**
 * The registry's active projects by Telegram topic: topic id → their titles. One rule for the tree and the Work
 * list. Leaves out other statuses, a project without a topic, and the excluded topic (the Chief of Staff's own).
 * A goal linked under another active project of the same topic is that project's work, not a second project.
 */
export function activeRegistryTopics(rows: readonly RegistryProjectRow[], excludeTopicId: number | null = null): Map<number, string[]> {
  const byTopic = new Map<number, string[]>();
  const active = new Map(rows.flatMap((r) => (r?.status === 'active' && typeof r.id === 'string' ? [[r.id, registryTopicId(r.telegramTopicId)] as const] : [])));
  for (const row of rows) {
    if (!row || (row.kind ?? 'project') !== 'project' || row.status !== 'active' || typeof row.title !== 'string' || !row.title.trim()) continue;
    const topicId = registryTopicId(row.telegramTopicId);
    if (topicId === null || topicId <= 1 || topicId === excludeTopicId) continue;
    if (row.parentProjectId !== row.id && active.get(String(row.parentProjectId)) === topicId) continue;
    byTopic.set(topicId, [...(byTopic.get(topicId) ?? []), row.title]);
  }
  return byTopic;
}

/**
 * The projects registry's own word on which project belongs under which: the child's conversation → its parent's.
 * Only where every open project of the child's conversation names one and the same other conversation, through a
 * parent that is open itself. A missing or closed parent, two different ones, a parent in the same conversation and
 * a circle give no entry. It says where the child's chat stands, never whose project it is.
 */
export function projectParentChats(rows: readonly RegistryProjectRow[]): Map<string, string> {
  const open = rows.filter((r) => (r.kind ?? 'project') === 'project' && (r.status === 'active' || r.status === 'paused'));
  const chatOf = new Map<string, number | null>();
  // An id that stands twice names no single project.
  for (const r of open) if (typeof r.id === 'string') chatOf.set(r.id, chatOf.has(r.id) ? null : registryTopicId(r.telegramTopicId));
  const named = new Map<number, Set<number | null>>();
  for (const r of open) {
    const chat = registryTopicId(r.telegramTopicId);
    if (chat === null) continue;
    // The child too has to be one project with one chat: an id that stands twice leaves its chats where they are.
    const known = typeof r.id === 'string' && chatOf.get(r.id) === chat;
    const parent = known && typeof r.parentProjectId === 'string' ? chatOf.get(r.parentProjectId) ?? null : null;
    (named.get(chat) ?? named.set(chat, new Set()).get(chat)!).add(parent === chat ? null : parent);
  }
  const parents = new Map<number, number>();
  for (const [chat, of] of named) { const [parent] = of; if (of.size === 1 && parent != null) parents.set(chat, parent); }
  const out = new Map<string, string>();
  for (const [chat, parent] of parents) {
    const seen = new Set([chat]);
    let at: number | undefined = parent;
    while (at !== undefined && !seen.has(at)) { seen.add(at); at = parents.get(at); }
    if (at === undefined) out.set(`telegram:${chat}`, `telegram:${parent}`);
  }
  return out;
}

/** The `ref` of a registry link that says the record's conversation goes on under another project: "now-part-of:<project id>". */
export const NOW_PART_OF = 'now-part-of:';
/**
 * Conversations whose project goes on under another one: topic id → that project's topic id. Only where every open
 * record of the topic says so, and the project it names is open, has its own topic and does not itself go on elsewhere.
 */
export function continuedTopics(rows: readonly RegistryProjectRow[]): Map<number, number> {
  const open = rows.filter((r) => r.status === 'active' || r.status === 'paused');
  const target = (r: RegistryProjectRow): string | null => {
    const refs = (Array.isArray(r.links) ? r.links : []).flatMap((l: { ref?: unknown } | null) => (typeof l?.ref === 'string' && l.ref.startsWith(NOW_PART_OF) ? [l.ref.slice(NOW_PART_OF.length)] : []));
    return refs.length === 1 ? refs[0] : null;
  };
  const homes = new Map(open.flatMap((r) => (typeof r.id === 'string' && target(r) === null ? [[r.id, registryTopicId(r.telegramTopicId)] as const] : [])));
  const found = new Map<number, number | null>();
  for (const r of open) {
    const from = registryTopicId(r.telegramTopicId);
    if (from === null) continue;
    const to = homes.get(target(r) ?? '') ?? null;
    found.set(from, found.has(from) && found.get(from) !== to ? null : to);
  }
  return new Map([...found].flatMap(([from, to]) => (to !== null && to !== from ? [[from, to] as const] : [])));
}

/** A stored topic id as a number: the registry keeps it as text, an older record as a number. Null for anything else. */
export function registryTopicId(value: unknown): number | null {
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^\d{1,15}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

/**
 * The projects registry as phone-tree projects: each active project bound to a Telegram topic, keyed
 * "telegram:<topic>". Read-only; it creates no Chief of Staff tracking. A topic bound to more than one active
 * project is left out (no guess), as is the excluded topic (the Chief of Staff conversation, the tree's root).
 */
export function registryTreeProjects(rows: readonly RegistryProjectRow[], telegramChatId: string, excludeTopicId: number | null = null): Array<{ ref: ConversationRef; title: string; conversationKey: string; source: 'registry' }> {
  if (!telegramChatId) return [];
  const out: Array<{ ref: ConversationRef; title: string; conversationKey: string; source: 'registry' }> = [];
  for (const [topicId, titles] of activeRegistryTopics(rows, excludeTopicId)) {
    if (titles.length !== 1) continue;
    out.push({ ref: { kind: 'conversation', platform: 'telegram', chatId: telegramChatId, topicId }, title: titles[0], conversationKey: `telegram:${topicId}`, source: 'registry' });
  }
  return out;
}

/** Chief of Staff projects first; a registry project adds only a conversation no tracked project holds. */
export function mergeTreeProjects<T extends { conversationKey: string }>(tracked: readonly T[], registry: readonly T[]): T[] {
  const seen = new Set(tracked.map((p) => p.conversationKey));
  return [...tracked, ...registry.filter((p) => !seen.has(p.conversationKey) && (seen.add(p.conversationKey), true))];
}
