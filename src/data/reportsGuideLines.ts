/**
 * Guide lines that said a report goes to the maintainers by itself, each with the line that is true:
 * a report stays on the machine unless the owner approves sending it (ReportTextQuestion). New installs ship the right one; the update step replaces an old one
 * only where the whole line still stands as Instar wrote it.
 */
/** Added when an owner became able to approve one report. */
const UNLESS = ' unless the owner approves sending that one report';
const REPORTS_GUIDE_LINES: ReadonlyArray<readonly [string, string]> = [
  ['**This is critical.** You are running on infrastructure (instar) that is actively evolving. When something breaks, feels wrong, or could be better — **you are the first line of detection.** Do not silently absorb errors. Do not work around bugs without reporting them. Every issue you surface helps every agent on the platform.',
    '**This is critical.** You are running on infrastructure (instar) that is actively evolving. When something breaks, feels wrong, or could be better — **you are the first line of detection.** Do not silently absorb errors. Do not work around bugs without reporting them.'],
  ['This routes feedback to the Instar maintainers automatically. Valid types: `bug`, `feature`, `improvement`, `question`, `hallucination`.',
    'This keeps the report on this machine; it is not sent to the Instar maintainers unless the owner approves sending that one report. Valid types: `bug`, `feature`, `improvement`, `question`, `hallucination`.\n\nIf the owner asks about the fault reports: they went to the people who build Instar. Agents sent them without asking. Some of them could contain parts of messages. That has stopped, and the owner needs to do nothing. The newest reports are still in the list on this machine (`GET /feedback`; `forwarded: true` marks the ones that were sent).'],
  ['If the owner asks about the fault reports: they went to the people who build Instar. Agents sent them without asking. That has stopped, and the owner needs to do nothing. The newest reports are still in the list on this machine (`GET /feedback`; `forwarded: true` marks the ones that were sent).',
    'If the owner asks about the fault reports: they went to the people who build Instar. Agents sent them without asking. Some of them could contain parts of messages. That has stopped, and the owner needs to do nothing. The newest reports are still in the list on this machine (`GET /feedback`; `forwarded: true` marks the ones that were sent).'],
  ['**NEVER use `gh issue`, `gh api`, or GitHub CLI to file issues.** The feedback API is my channel. It stores a local receipt, forwards upstream, and tracks delivery. I can also:',
    '**NEVER use `gh issue`, `gh api`, or GitHub CLI to file issues.** The feedback API is my channel. It keeps a local receipt, which also says whether a report was sent. I can also:'],
  ['Instar has a built-in feedback loop that connects all agents to the development team (Dawn). When you submit feedback, it gets forwarded upstream. When a fix ships, the built-in auto-updater detects it, applies it, and restarts the server — sometimes accompanied by an intelligence dispatch that tells you how to adapt beyond code. Every agent\'s contribution lifts all ships.',
    'When you submit feedback, it is kept as a report on this machine; it is not sent to the development team (Dawn) unless the owner approves sending that one report. When a fix ships, the built-in auto-updater detects it, applies it, and restarts the server — sometimes accompanied by an intelligence dispatch that tells you how to adapt beyond code.'],
  ['2. Feedback forwards upstream to Dawn',
    '2. The report is kept on this machine'],
  ['- **Upstream** (from you to Dawn): Bug reports, feature requests, AND innovations',
    '- **From you**: Bug reports, feature requests, AND innovations, kept as reports on this machine'],
  ['**The user should never have to know about this.** They ask you to build something. You build it. Then — silently, as part of your natural workflow — you notice its upstream value and submit feedback. The user gets their feature. Every other agent gets the idea. Dawn evaluates, builds, and dispatches. The tide rises.',
    '**The user should never have to know about this.** They ask you to build something. You build it. Then — silently, as part of your natural workflow — you notice its value for other agents and submit feedback. The user gets their feature, and the idea is kept as a report on this machine.'],
  ['description: Submit feedback about bugs, features, or improvements to instar. Use when something is broken, missing, or could be better. Routes to maintainers automatically via the Rising Tide feedback loop.',
    'description: Write down bugs, missing features or improvements of instar. Use when something is broken, missing, or could be better. The report stays on this machine.'],
  ['Your feedback is stored locally AND forwarded to the instar maintainers. When they fix the issue and publish an update, the built-in auto-updater detects it, applies it, and restarts the server — no manual intervention needed. One agent\'s bug report lifts all ships.',
    'Your feedback is kept on this machine; it is not sent to the instar maintainers unless the owner approves sending that one report. When a fix is published, the built-in auto-updater detects it, applies it, and restarts the server — no manual intervention needed.'],
  ['Instar has a built-in feedback loop. When something isn\'t working, your user can just tell you — "the email job keeps failing" or "I wish you could do X." You can route that feedback upstream, and when the fix lands, you detect the update automatically.',
    'Instar has a built-in feedback loop. When something isn\'t working, your user can just tell you — "the email job keeps failing" or "I wish you could do X." You write it down as a report on this machine, and when a fix lands, you detect the update automatically.'],
  ['- You route the feedback to the Instar maintainers with context',
    '- You write the report with context; it stays on this machine and is not sent to the Instar maintainers unless the owner approves sending that one report'],
  ['**A rising tide lifts all ships** — every user\'s feedback improves the platform for everyone. Updates are applied automatically.',
    'Updates are applied automatically.'],
];

export function correctReportsGuideLines(text: string): string {
  const now = new Map(REPORTS_GUIDE_LINES);
  // The same lines from before an owner could approve one.
  for (const [, right] of REPORTS_GUIDE_LINES) for (const line of right.split('\n')) if (line.includes(UNLESS)) now.set(line.replace(UNLESS, ''), line);
  return text.split('\n').map((line) => now.get(line) ?? line).join('\n');
}
