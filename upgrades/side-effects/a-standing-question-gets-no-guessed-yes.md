# Claude Code gets no yes from the words on its screen, and a standing question is written down from start to end: side effects

**Change class:** correction — corrects: observed: the watcher for open menus could press yes on a permission question of Claude Code because of two sentences on the screen, and wrote no line when a menu was gone, found on 28 December while its log was read — surface: running sessions, the instructions of every agent, and the next run of a job.

Tier 1. Runtime file: src/monitoring/PermissionPromptAutoResolver.ts, src/core/SessionManager.ts, src/commands/server.ts, src/scheduler/JobScheduler.ts, src/core/PostUpdateMigrator.ts, src/core/types.ts, and texts in PresenceProxy.ts, StuckSignatureClassifier.ts, guardManifest.ts and agyPatterns.ts. Test file: tests/integration/permission-prompt-resolver-wiring.test.ts (rewritten), tests/unit/permission-prompt-auto-resolver.test.ts (rewritten), and cases in permission-question-hook and the tests of the menus. One case that came with another change, "is quiet by default: agent-health lane, with the reason that names the session", is taken out: it read the entry in the list for the owner, and that entry no longer exists. Other cases check that nothing goes into that list any more.

- **Harm removed.** A part of Instar could say yes to a permission question of Claude Code because two known sentences stood on the screen. Those words do not show what would be allowed. And nobody could read in the log how long a session stood at a question.
- **Smallest change.** The part that pressed yes for Claude Code is taken out. The watcher stays, and also writes when a menu is gone and after how many seconds. While a menu stands, the session record says so, and the next run of a job is told. Every automatic answer writes down the choices, the answer and why. The entry in the list for the owner is gone.
- **Left out on purpose.** An answer that judges each case. Twenty refused cases are read by 6 January to see whether the work reached its goal another way. Before Grok is switched on anywhere, a question about deleting or overwriting must not get a yes by itself; that condition stands in the file and in its document.
- **Over-block and under-block.** A question that nobody answers stays open until Claude Code closes it by itself. Before, the watcher could have pressed yes on two known sentences.
- **Failure.** If the log cannot be written, the session goes on and only the line is missing. If the screen cannot be read, that look does not count. A menu redrawn in a form that nobody knows counts as gone although it still stands: then its line comes too early, and a new one begins when it is seen again. For Claude Code no key hangs on that. If the old lines cannot be read after a restart, a standing menu counts from the next look.
- **Does the server wait?** No new wait. The watcher looks as often as before.
- **Layer and authority.** The watcher may no longer answer Claude Code. For Grok and Antigravity nothing is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own sessions and writes its own log, because the screen is on that machine. The note for the next run of a job goes the way of every handoff note: a run on another machine does not get it and starts as before this change. For a team: record and log name the session, the kind and the time, never a person, and nobody may read more than before.
- **External surfaces.** Running sessions, the next run of a job, and the instructions of every agent.
- **Rollback.** Revert the commit. The old text returns to the instructions of an agent only by hand; the lines in the log stay and harm nothing.
- LIVE: on with the installation; no setting is needed.

## Seen before

- **Searched:** every place that answers a permission question or reads the watcher, and the words of the owner about automatic answers.
- **Found:** the owner asked for automatic answers in the conversation about Grok on 16 August; the message is on record with us, its words stay private. So that part stays. His words do not name Antigravity: its same step was there before, and leaving it unchanged is our own choice.
- **Differs:** the hook for permission questions gives Claude Code a valid no. It came with an earlier change and now also writes its line.
- **Same line of work:** messages wait while a menu is open; that change came just before.

## Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named seven points.

- **The request of the owner stood here without a source, and was stretched to Antigravity.** Right, and changed: the message is on record with us and was about Grok. For Antigravity the record now says that keeping it is our own choice.
- **No word about a team, and none about another machine.** Right, both stand here now. The note for the next run of a job stays on the machine of the run, like every handoff note.
- **Two looks without a menu do not prove that it is gone.** Right as a limit, and written down now: the line can come too early. For Claude Code no key hangs on it.
- **"This one time" is chosen by its label.** True, and unchanged by this change. That is why a condition stands before Grok is switched on: a question about deleting or overwriting must not get a yes by itself.
- **A harmless step of Claude Code gets no yes either.** Intended. Two known sentences do not show whether a step is harmless. It does not wait for ever: the hook says no to a command it cannot read, and other questions stay with the program. Twenty refused cases are read by 6 January.
- **Messages wait while a menu is open.** Not part of this change; an earlier one brought it, with a word to the inside after some minutes.

**Simplest route.** Taking the key away is less code than teaching it to judge. What the screen cannot show, the watcher does not guess.

## Framework generality

claude-code: no key any more. grok-build and antigravity-cli: still "yes, this one time", chosen by its label, nothing when the menu is unclear; in a running server the menus of grok-build do not reach that part yet, as before. codex-cli and gemini-cli: nothing is answered, as before. The watcher sees the menus whose shape the first check of the loop knows.
