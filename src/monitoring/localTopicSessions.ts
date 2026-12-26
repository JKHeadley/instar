export interface LocalTopicSessionRecord {
  tmuxSession: string;
  telegramTopicId?: number;
  jobSlug?: string;
}

export interface LocalTopicSessions {
  sessions: Map<number, string>;
  ambiguousTopics: Set<number>;
}

/** The conversation number an interactive session carries itself; never a job's. Callers ask the registry first. */
export function resolveTopicFromSessionRecord(
  record: { telegramTopicId?: number; jobSlug?: string } | undefined,
): number | null {
  if (!record || record.jobSlug || !Number.isFinite(record.telegramTopicId)) return null;
  return record.telegramTopicId as number;
}

/** Resolve local sessions from the file binding first, repairing only a stale named binding. */
export function resolveLocalTopicSessions(
  records: readonly LocalTopicSessionRecord[],
  topicForSession: (sessionName: string) => number | null,
  registeredForTopic: (topicId: number) => string | null,
  registerTopic: (topicId: number, sessionName: string) => void,
): LocalTopicSessions {
  const runningNames = new Set(records.map((record) => record.tmuxSession));
  const byTopic = new Map<number, LocalTopicSessionRecord[]>();
  for (const record of records) {
    const topicIdValue = topicForSession(record.tmuxSession) ?? resolveTopicFromSessionRecord(record);
    if (typeof topicIdValue !== 'number' || !Number.isFinite(topicIdValue)) continue;
    const topicId = topicIdValue;
    const matches = byTopic.get(topicId) ?? [];
    matches.push(record);
    byTopic.set(topicId, matches);
  }
  const resolved = new Map<number, string>();
  const ambiguousTopics = new Set<number>();
  for (const [topicId, matches] of byTopic) {
    if (matches.length > 1) ambiguousTopics.add(topicId);
    const registered = registeredForTopic(topicId);
    const sessionName = matches.find((match) => match.tmuxSession === registered)?.tmuxSession
      ?? matches[0].tmuxSession;
    resolved.set(topicId, sessionName);
    if (matches.length === 1 && registered && !runningNames.has(registered)) {
      try { registerTopic(topicId, sessionName); } catch (err) {
        // @silent-fallback-ok — the session is still counted as live; the next round corrects the file.
        console.error(`[localTopicSessions] could not correct the session of topic ${topicId}:`, err);
      }
    }
  }
  return { sessions: resolved, ambiguousTopics };
}
