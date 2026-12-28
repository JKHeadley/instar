# Side-Effects Review — Shell commands of a session do not get TMUX

**Version / slug:** `group-shell-commands-of-a-session-do-not-get-tmux`

**Change class:** correction — corrects: observed: on 26 and 27 December 2026 a trial script with its own tmux folder closed the running sessions of the machine — surface: src/core/PostUpdateMigrator.ts, src/core/frameworkSessionLaunch.ts, the shell commands inside agent sessions

## Three questions

1. **Harm removed, and how often:** on 26 and on 27 December 2026 a trial script that named its own tmux folder closed the running sessions of the machine instead of its own. Everyone who had a conversation open there waited until the sessions were started again.
2. **Smallest change:** one more command, `unset TMUX TMUX_PANE`, in the line the start hook already writes for the shell commands of Claude, and two start options for Codex that hand over both variables empty.
3. **Left out on purpose:** no program in front of tmux that refuses to close sessions, no new check for scripts, and no change for the session itself or for hooks: three hooks ask tmux which session they are in and need the variable.

## What is known and what is inferred

- Known: a running session takes this up at its next start, resume or compaction. Nothing is restarted for it.
- Known: a script that names the shared tmux folder or socket itself still reaches the real sessions. This change only makes sure that a script which names its own folder gets its own.
- Known: three hooks (autonomous-stop-hook, build-stop-hook, compaction-recovery) ask tmux without a target. They may not be moved into a shell command: without TMUX that question does not fail, it names whichever session was used last.
- Known: Claude reads the line from a file its start hook writes. A session without that hook keeps the variable.
- Known: Pi and the other engines are not changed, so their shell commands still get TMUX. Both cases came from sessions of Claude.

## What changes

- `src/core/PostUpdateMigrator.ts`: the line both start hooks write for the shell commands of a session also removes TMUX and TMUX_PANE. Its function has a name that fits both parts now.
- `src/core/frameworkSessionLaunch.ts`: both ways of starting Codex pass the two variables on to shell commands empty. An exclude list would have replaced a list of the person's own.
- `tests/unit/clear-seed-hook.test.ts`, `tests/unit/session-start-source-routing.test.ts`: the existing case for that line now also sets TMUX and shows that it is gone, in bash and zsh.
- `tests/unit/frameworkSessionLaunch.test.ts`: one case for both start forms of Codex. `tests/unit/job-launch-golden.test.ts`, `tests/unit/codex-launch-contract.test.ts`: the expected start lines.

## 1. Over-block

A shell command that asks tmux which session it runs in would get no true answer any more. A search over the source, the scripts, the skills and the packages shows that question in three hooks only, and hooks keep the variable.

## 2. Under-block

A script that names the shared socket itself, or a session whose start hook did not run, is not covered.

## 3. Level-of-abstraction fit

At the two places that already set up the shell commands of a session. A rule in the instructions was there since 26 December 2026 and did not prevent the second case.

## 4. Signal vs authority compliance

None. It refuses nothing and decides nothing.

## 4b. Judgment-point check

None: two variables are removed, always.

## 5. Interactions

The line for patterns that match nothing stays as it was and runs first. Marks that tell our programs they run inside an agent session (INSTAR_SESSION_ID and the one of Claude) are not touched.

## Framework generality

Claude Code gets the line through the file its session start writes for shell commands. Codex gets two launch arguments, in the headless and the interactive form. Every other engine that starts through the same function is launched exactly as before: its shell commands still see TMUX, and this change does not claim to protect them.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change in the app or the dashboard.

## Self-action
none new. The start hook runs as before.

## Simplest robust route
simplestRobustRoute: Required outcome: a script that names its own tmux folder reaches only its own sessions. A rule for the authors of scripts is out: it stood and was not enough. A guard that reads scripts for a closing command is out: the command was inside a file. A program in front of tmux is out: it would have to tell good closings from bad ones. Failure prevented: all conversations of a machine closed by a trial. Guard: the case of each start hook, run in bash and zsh, and one case for Codex.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine does this for the sessions it starts itself, with the hook files and the start lines of its own installation. Nothing is stored or exchanged, because the variable names a tmux server of that machine only.

## Team posture
Who may see: nothing new is shown. Who may act: unchanged; nobody sets it.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every place that writes the line for shell commands, both start forms of Codex, and every place that reads TMUX or asks tmux without a target
- **Found:** tests already start their own tmux server without these variables
- **Differs:** a script written inside a session inherits them, and nothing removed them there.

## Constitution check

run once on 27 December 2026, 15:58 (Pacific time), on the text before these three answers; 113 standards checked, three points raised, none changes the code.
- Other engines stay as they are: Claude has a file for its shell commands and Codex an option, so the session itself can keep the variable that three hooks need. For Pi and the others no such separate place was looked for. This is a limit of the change, named below.
- TMUX_PANE goes too: it is only the number of a pane and says nothing about whose tmux it belongs to. Beside a private tmux it can name a pane of the wrong one.
- The failure itself was repeated by hand, listing only, with a private folder beside the real tmux, before and after the change. The tests hold fast the cause, the variable that a shell command receives; they do not start two tmux servers.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 27 December 2026: PASS on the code, read, not run. Checked by a search over src, scripts, skills, packages and .claude: the question to tmux without a target stands in three hooks only, and hooks keep TMUX. On this reader's advice Codex gets an empty value instead of an exclude list, so a person's own list stays.
