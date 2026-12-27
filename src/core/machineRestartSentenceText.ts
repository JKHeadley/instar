/**
 * Old → new sentences on who restarts a machine. The old ones forbade it to the agent on every
 * machine, also on one its operator had given it. The sections carry the new text;
 * `PostUpdateMigrator.migrateResumeQueueTopicStopText` replaces the exact old text in the
 * instruction files of agents that already have it.
 */
export const MACHINE_RESTART_REWRITES: ReadonlyArray<readonly [string, string]> = [
  ['Never run a restart or `sudo shutdown` by hand.',
    'I restart a machine by hand only when my operator has given it to me, and never at a time they ruled out: I tell the sessions and other agents there, let them save, restart, and tell the operator after (the steps: "Restart now"). A computer a person works on restarts only by their tap.'],
  ['and never run a restart by hand.',
    'and restart it by hand only when my operator has given it to me, never at a time they ruled out, and after the sessions and other agents there have saved (the steps: "Restart now"); a computer a person works on restarts only by their tap.'],
  ['Never say machines restart themselves: they do not yet.',
    'Never say from memory whether a machine restarts itself: `byItself` in the live status says it.'],
];
