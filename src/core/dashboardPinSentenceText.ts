/**
 * Old → new instruction sentences about the dashboard PIN. The old ones told the agent to read the
 * PIN from its settings and hand it out in the chat. The templates carry the new text;
 * `PostUpdateMigrator.migrateResumeQueueTopicStopText` replaces the exact old text in CLAUDE.md and
 * its AGENTS.md / GEMINI.md copies, which are only ever appended to.
 */
const HOW_THE_OWNER_GETS_IT = 'The owner gets the PIN by writing "fix dashboard" in the Attention topic; their private chat then gets it, or says where their phone shows it. NEVER write the PIN into a group or a shared chat.';

export const DASHBOARD_PIN_REWRITES: ReadonlyArray<readonly [string, string]> = [
  [' to users — just give them the PIN.', ` to users. ${HOW_THE_OWNER_GETS_IT}`],
  ['give them the tunnel URL + PIN. Read the PIN from your config.json.', 'give them the tunnel URL; how the owner gets the PIN is under Authentication above.'],
  ['It always contains the latest dashboard URL + PIN, pinned for instant access.',
    'It always contains the latest dashboard URL, pinned for instant access, and never the PIN: the owner writes "fix dashboard" in the Attention topic and their private chat then gets it, or says where their phone shows it.'],
  ['(give the dashboard URL + PIN)', '(give the dashboard URL)'],
  ['(dashboard URL + PIN)', '(dashboard URL)'],
  ['(tunnel URL + PIN)', '(tunnel URL)'],
  ['share the dashboard URL + PIN.', 'share the dashboard URL.'],
  ['the tunnel link + PIN rather', 'the tunnel link rather'],
  // The private chat no longer always gets the PIN itself: an owner phone that can show it is named instead.
  ['it comes to their private chat. NEVER write the PIN', 'their private chat then gets it, or says where their phone shows it. NEVER write the PIN'],
  ['in the Attention topic and gets it in their private chat.', 'in the Attention topic and their private chat then gets it, or says where their phone shows it.'],
];
