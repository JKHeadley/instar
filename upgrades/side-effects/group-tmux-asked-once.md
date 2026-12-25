# Side-Effects Review — Group: the server starts tmux once where it started it twice

**Version / slug:** `group-tmux-asked-once`

**Change class:** correction — corrects: observed: on 2026-12-24, 18:05 to 18:10 Pacific, the server of one machine started tmux 648 times in five minutes only to ask whether a session exists, 3.7 seconds of standing still — surface: the server answers while many sessions are open

1. **Harm:** on 24 December 2026, 18:05 to 18:10 Pacific, one server started tmux 648 times in five minutes only to ask whether a session exists. Each start holds the only thread of the server, together 3.7 seconds. (1) About 500 of them fit the watcher for stuck input, which asked this question before it read the same session's screen; that part is an estimate from its round and the number of sessions. (2) About 150 belong to the check whether a session is alive, which asked it before a second question that proves the same. (3) Before each delivery of a message the server also read the visible screen and compared its lines with 10,000. A screen has a few dozen lines, so the answer was always no. The delivery steps of that machine started tmux about 339 times in five minutes, 2.2 seconds.
2. **Smallest change:** in the first two the questions change places, and whether the session exists is asked only when the other answer did not prove it; the line count, its limit and the branch behind it are removed.
3. **Left out:** remembered answers, because a session that was just ended must never look alive; other intervals; and a new measure of how full a session is. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Two steps change places; when Enter is pressed does not change | group-tmux-asked-once.md | upgrades/side-effects/tmux-asked-once.eli16.md |
| Two questions change places; the verdict stays the same | group-tmux-asked-once.md | upgrades/side-effects/tmux-asked-once.eli16.md |
| Only a removal; the messages arrive as before | group-tmux-asked-once.md | upgrades/side-effects/tmux-asked-once.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three take a program start from the only thread of the server. One test run serves them, and each can be undone alone.
- **What is run:** the own tests of the members, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the watcher and a delivery both ask about sessions, but none calls the changed part of another.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing is blocked. If tmux itself hangs, the blocking liveness check can wait for two limits of five seconds instead of one.
2. **Under-block:** a session counts as dead in the same two cases as before. A pane whose fields are empty is never taken as proof of life.
3. **Level of abstraction:** the order of two existing questions, and the removal of a third that had no effect.
4. **Signal vs authority:** no authority is added or moved. See docs/signal-vs-authority.md. The callers that end sessions keep their rule: only a proven absence counts as dead.
5. **Interactions:** when Enter is pressed, and which program must run in a session before a delivery, does not change.
6. **External surfaces:** none.
7. **Multi-machine posture:** machine-local by design: tmux and its sessions exist on one machine, and only the server there can ask it. Nothing is stored that could be shared.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

The liveness check serves sessions of claude-code, codex-cli and gemini-cli alike and has no branch on them here. The watcher still skips Codex sessions without a tracked draft before both steps.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added; each existing round starts fewer programs.

## Tests

- Watcher: Without the change 1 of 31 cases of its test file fails, the intended one; with it 196 of 196 cases pass, and 101 of 101 of five more files.
- Liveness: Without the change 1 of 32 cases fails, the planned one; with it 834 of 834 cases pass.
- Line count: Without the change 7 of 28 cases fail, one new and six whose made-up tmux no longer has the removed line count; with it 369 of 369 cases pass, and 75 of 75 of two more files.

## 6b. Operator-surface quality

No screen, button or text changes.

## 6c. Delight the user

An agent with many open sessions stands still less often and answers more evenly.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new starts or repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the check that does not block was added earlier with the same two questions, and the watcher was told earlier to skip idle Codex sessions.
- **Differs:** the second start itself is gone.

## Constitution check

Checked once for each change on 24 December 2026, every run completed. Watcher: one possible point, its round of ten seconds and thirty lines, both unchanged. Liveness: two possible points, the limit of five seconds, unchanged, and the reason why the answer belongs to one machine, now named. Line count: one possible point, a sentence about a later measure; it is gone, and no work is postponed.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The watcher for stuck input asks tmux once per session

Tier 1. Files: src/core/StuckInputSentinel.ts, tests/unit/StuckInputSentinel.test.ts, upgrades/next/stuck-input-watcher-asks-tmux-once.md (release note).

- **Harm removed.** About 500 of the 648 starts above, estimated from the watcher's round of ten seconds and about 18 Claude sessions.
- **Smallest change.** The two steps change places. The question comes only when there is no screen.
- **Left out on purpose.** No memory between rounds, no new interval, no change to when Enter is pressed.

### Review

- **Over-block and under-block.** The decision to press Enter reads the same screen as before.
- **A session that is gone.** The screen is missing, the question says no, and the same cleaning up runs as before.
- **A screen that cannot be read while the session lives.** Nothing happens in this round, as before.
- **A session that ends between the two steps.** Before, it was seen in the next round; now it is seen in the same one.
- **Layer and authority.** See docs/signal-vs-authority.md. No gate gains or loses authority.
- **Interactions.** Codex sessions without a tracked draft are still skipped before both steps.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each server watches the sessions of its own machine.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the watchers that read screens, and the changes to them in the release notes.
- **Found:** the same watcher was told earlier to skip idle Codex sessions, for the same reason.
- **Differs:** Claude sessions still paid for both steps.

### Constitution check

One run on the final text, 112 standards, one finding.

- **Judgment Within Floors (round of ten seconds, thirty lines).** Both values were there before and are unchanged. This change only drops a program start.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The check whether a session is alive starts tmux once

Tier 1. Files: src/core/SessionManager.ts, tests/unit/session-manager-is-session-alive-async-tristate.test.ts, upgrades/next/liveness-check-asks-tmux-once.md (release note).

- **Harm removed.** The second program start of every check, about 150 blocking ones in five minutes, plus the same number of starts saved in the form that does not block.
- **Smallest change.** The two questions change places. The first one stays for the cases in which the pane says nothing.
- **Left out on purpose.** No remembered answers: a session that was just ended must never look alive. The old form behind the switched-off setting stays as it is.

### Review

- **Tried on tmux 3.8.** A living pane gives 0, a finished one gives 1, and a session that is gone gives only empty fields with exit code 0. Without a tmux server the call fails.
- **Over-block and under-block.** A session counts as dead in the same two cases as before: the existence question says it is absent, or its pane says it is finished. One case gets better: when the pane answers and the existence question would have timed out, the form that does not block said "unknown" and now gives the proven answer. A pane whose fields are empty is never taken as proof of life.
- **An older tmux that does not fill the field.** Both questions are asked, as before.
- **A tmux that hangs.** The blocking form can wait for two time limits of five seconds instead of one, because the second question follows the first. The result is the same as before.
- **Layer and authority.** See docs/signal-vs-authority.md. The callers that end sessions keep their rule: only a proven absence counts as dead.
- **Interactions.** The exit status of a finished pane is read from the same answer as before.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: tmux and its sessions exist on one machine only, and only the server there can ask it. Nothing is stored that could be shared.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.
- **One older test answered for a session that does not exist.** Its made-up tmux said "no such session" and, for the same session, gave a full pane with an exit code. Real tmux gives empty fields there (tried on 3.8), so the made-up answer now does the same. What the test expects is unchanged.

### Seen before

- **Searched:** the code and the release notes for the two tmux questions and for remembered answers.
- **Found:** the check that does not block was added earlier with the same two questions.
- **Differs:** that change removed the waiting, not the second start.

### Constitution check

One run on the final text, 112 standards, two findings.

- **Rule 57 (time limit of five seconds).** The limit was there before and is unchanged. A pane that does not answer in time still counts as alive when the session exists.
- **Rule 32 (reason for machine-local).** The reason is now written above, under multi-machine posture.

### Framework generality

The check is the same for sessions of claude-code, codex-cli and gemini-cli: it asks tmux about the pane and has no branch on the program here. What a finished or a missing pane means does not change.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A delivery no longer counts the lines of the screen

Tier 1. Files: src/messaging/MessageDelivery.ts, src/messaging/messageDeliveryTmuxOps.ts, src/messaging/types.ts, src/monitoring/StudioServingTrace.ts, tests/unit/message-delivery.test.ts, tests/unit/message-delivery-tmux-ops-wiring.test.ts, tests/unit/terminal-control-bytes.test.ts, upgrades/next/delivery-skips-the-line-count.md (release note).

- **Harm removed.** One blocking program start per delivery attempt.
- **Smallest change.** Only a removal. No line of product code is added.
- **Left out on purpose.** No new measure of how full a session is, because no harm from a long message was seen. The short form itself stays, because it is part of the interface.

### Review

- **Why the limit was never reached.** The read had no start line, so tmux gives the visible screen only. The screens of the sessions on that machine have 24 or 50 lines, and the limit was 10,000.
- **Over-block and under-block.** Which program runs in the session is still asked before each delivery, and every refusal stays.
- **What a session receives.** The same full message as before.
- **Layer and authority.** See docs/signal-vs-authority.md. No gate gains or loses authority.
- **Interactions.** A name for this read is also gone from the list of the time trace, which has no other user of it.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: the message is typed on the machine on which the session runs.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the code, the tests and the messaging specification for the limit and for the short form.
- **Found:** the specification planned the short form for full sessions; no test ever drove a delivery into it.
- **Differs:** nothing replaces it here.

### Constitution check

One run on the final text, 112 standards, one finding.

- **No Deferrals (the plain overview spoke of building a measure "one day").** The sentence is gone. No work is postponed: no harm from a long message was seen, so nothing is owed.

### Framework generality

The delivery is the same for sessions of claude-code, codex-cli and gemini-cli: the removed read and its limit had no branch on them, and the ways in which a message is typed into each of them do not change.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
