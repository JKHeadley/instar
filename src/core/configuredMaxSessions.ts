/**
 * The configured session cap. The live key is `sessions.maxSessions`; a legacy
 * top-level `maxSessions` is honoured only when the nested key is absent.
 *
 * The resume-queue drainer and the liveness reconciler read only the legacy key,
 * so on an agent with `sessions.maxSessions: 24` and no top-level key they fell
 * back to 10 and, with more than 10 sessions running, never drained a revive
 * (Studio, 10-11 Dec 2026: 36 "session-cap" gate blocks, 3 entries stuck).
 */
export function configuredMaxSessions(
  config: { sessions?: { maxSessions?: number }; maxSessions?: number },
  fallback: number,
): number {
  return config.sessions?.maxSessions ?? config.maxSessions ?? fallback;
}
