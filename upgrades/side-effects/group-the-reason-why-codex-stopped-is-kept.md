# Side-Effects Review — The reason why a Codex program stopped is kept and recognised

**Version / slug:** `group-the-reason-why-codex-stopped-is-kept`

**Change class:** correction — corrects: observed: a Codex session that ended at a limit was stored without that reason and no notice was sent — surface: src/core/SessionManager.ts, src/monitoring/rateLimitDetection.ts, src/commands/server.ts

## Three questions

1. **Harm removed, and how often:** when a program ends with an error, tmux can lose its last line, and with it the reason. On Linux with tmux 3.6a, beside a full test part, it was missing in 26 of 800 endings on 27 December 2026, and in 9 of 450 on a quiet machine. A test of this repository showed the same picture twice that day on such machines, once in the run of main itself: the right end, without the reason. That these two are the same loss is very likely, not proven.
2. **Smallest change:** one more tmux command in the step that already keeps a failed window: a pipe that goes to nowhere. With it none of 800 lines was lost. And one comparison that uses the existing list of limit sentences for Codex too.
3. **Left out on purpose:** a newer tmux as the way out, because tmux 3.8a still lost one line in 800; a second list of sentences; and the look at a Codex session that is still running at its limit, which nobody has met in 21 days of histories.

## What is known and what is inferred

- Known: a small program that throws the text away stays beside each session until the session ends. It sleeps, unless the session writes.
- Known: the count under load was made with a small stand-in program. The real Codex was tried in eight endings at the usage limit and eight at a refused request, with the real session code on tmux 3.6a and 3.8.
- Known: a session whose exit code nobody could read gets no such reason, as before.
- Known: the reason needs an exit code for an error and a sentence at the start of one of the last lines. If Codex printed that sentence and then failed for another reason, the record would name the limit.
- Known: the notice, its one per session and its advice exist already. Several sessions that end at the same limit give one notice each. None was seen in the seven days, so nothing is bundled here.

## What changes

- `src/core/SessionManager.ts`: the step that keeps a failed window also gives it a pipe to nowhere. The reason is asked from `codexEndedAtLimit`.
- `src/monitoring/rateLimitDetection.ts`: new `codexEndedAtLimit`. It knows the refused request, as before, and the sentences of the existing list, with Codex's own lead and its curved apostrophe.
- `src/commands/server.ts`: the notice says that Codex reported a limit. It no longer claims a 429 in every case.
- `tests/unit/dead-job-pane-cleanup.test.ts`: the case with a real terminal program takes the same step as the product and expects the pipe.
- `tests/unit/rate-limit-detection.test.ts` and `tests/unit/session-manager-is-session-alive-async-tristate.test.ts`: the sentence that the real Codex prints.

## 1. Over-block

A Codex program that fails for another reason and whose last lines begin with a sentence of the list would be stored as stopped at a limit. The sentence must open the line, so quoted text does not count.

## 2. Under-block

A new wording of Codex is not recognised. The session is then stored as failed, without this reason, as today.

## 3. Level-of-abstraction fit

In the one step that keeps a failed window, and in the one step that names the reason. Both exist.

## 4. Signal vs authority compliance

It blocks nothing and changes no permission. It names a reason and sends the notice that already exists.

## 4b. Judgment-point check

None: an exit code and fixed sentences of another program.

## 5. Interactions

The pipe is set again when the step runs again; tmux then closes the old one. Nothing else in the program uses a pipe on a window. The step also runs for Claude Code sessions, which keep their last lines too.

## 6. External surfaces

The owner can now get the existing notice also when the account's own limit stopped a Codex session, once for each session. In the seven days before 27 December 2026 no Codex session was seen to end with a readable error, so no such notice would have been sent in that time; a few were cleared away by a restart of the server without an exit code. The scheduler starts no job from 95 percent of a limit on, so the notice does not repeat with every planned job.

## 6b. Operator-surface quality

The notice reads: Codex work stopped at a limit. It says what stopped and that the work can go on with another signed-in account or after the reset.

## 6c. Delight the user

A stopped Codex session says why it stopped, and says it correctly.

## Self-action
One notice for each session that ended at a limit, by the existing way. Nothing is started again by it.

## Simplest robust route
simplestRobustRoute: Required outcome: the reason for an ending is never lost between the program and the record. The other ways: a pause before the look does not bring a lost line back; a newer tmux makes the loss rare but does not end it; Codex writes no end state for a limit in its own files that could be read instead. Failure prevented: a session stops at a limit and nobody is told why. Guard: a case with a real terminal program, and the real sentence of Codex in two more.

## 7. Multi-machine posture
machine-local BY DESIGN: The window, its program and the record belong to the machine on which the session ran, as before. Reason: a terminal window exists only there.

## Team posture
Who may see: unchanged. Who may act: unchanged. The notice goes where it went before.

## 8. Rollback cost
Revert the commit. The reason of a Codex session that ended at its account's limit is stored in the form that exists for a refused request. The form of the record does not change.

## Seen before

- **Searched:** every use of a pipe on a window, every reader of the limit sentences, the tests that hold the old words of the notice, tmux's own source
- **Found:** #5410 of 27 December stores a session that ended with an error as failed; the notice for a refused request exists since earlier
- **Differs:** this change keeps and recognises the reason.

## Constitution check

one run on this text, completed (113 standards, 27 December 2026): six points, none asks for another change. After it, only the counts of sessions in section 6 were taken out.
- **The sentence could stand in the lines before another failure (Rule 20).** Right, and named under Known. The exit code must be an error, and the sentence must open its line.
- **One notice for each session, not one for each limit (Rule 52).** The notice exists. None was seen in seven days; named under Known.
- **The scheduler stops at 95 percent.** An existing setting that this change does not touch.
- **It tells the owner before it tries to repair (Rule 88), and the advice leaves the step to the owner.** Both belong to the existing notice. This change only corrects its cause.
- **The test program waits for a file without an end (Rule 55).** The test ends its own terminal server after each case, and the program with it.

## Second-pass review

**Reviewer:** Ladder Operations (non-author): PASS on the code. It read the whole program part and the tests, asked for the pipe on every version of tmux instead of only the older ones, and for the number of Codex sessions that ended at a limit. Both are in.
