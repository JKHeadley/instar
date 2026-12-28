/**
 * Which conversations belong to a project that is still going (S1879).
 *
 * The project registry is the durable source: a project names its topic and its
 * status. A session on the topic of a going project is waited for, not abandoned,
 * however long it is silent. Paused, completed, archived or abandoned ends the
 * protection at once: the registry reports each change of status or topic right
 * after it is stored, and the next question reads it again.
 *
 * The answer is asked for every session on every pass, so the topics are kept
 * between changes instead of reading the store each time.
 */

/** The parts of the InitiativeTracker this reads. */
export interface ProjectRegistryReader {
  list(filter: { kind: 'project' }): Array<{ status: string; telegramTopicId?: string }>;
  readStatus(): { loadError: string | null; dropped: number };
  onProjectAnchorChanged(listener: () => void): () => void;
}

/** With one of these the project asks for no protection. Any other status, also one that cannot be read, keeps it. */
const ENDED: ReadonlySet<string> = new Set(['paused', 'completed', 'archived', 'abandoned']);

/** Read again after this long even without a reported change (the store is wired in after the start). */
const REREAD_MS = 60_000;

export class ActiveProjectTopics {
  private topics: ReadonlySet<string> = new Set();
  private readAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly registry: ProjectRegistryReader, private readonly now: () => number = () => Date.now()) {
    registry.onProjectAnchorChanged(() => { this.readAt = Number.NEGATIVE_INFINITY; });
  }

  /** Never throws: an unreadable registry keeps what it last said. */
  has(topicId: number): boolean {
    if (this.now() - this.readAt >= REREAD_MS) this.read();
    return this.topics.has(String(topicId));
  }

  private read(): void {
    try {
      const going = new Set<string>();
      const ended = new Set<string>();
      for (const p of this.registry.list({ kind: 'project' })) {
        if (p.telegramTopicId) (ENDED.has(p.status) ? ended : going).add(p.telegramTopicId);
      }
      const { loadError, dropped } = this.registry.readStatus();
      // An incomplete read cannot say that a project it does not show is gone.
      if (loadError || dropped > 0) for (const t of this.topics) if (!ended.has(t)) going.add(t);
      this.topics = going;
    } catch { /* @silent-fallback-ok: an unreadable registry keeps the projects it last named; no other session gains anything */ }
    this.readAt = this.now();
  }
}
