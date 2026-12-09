# Side-Effects Review — One Decision Card: notices stop asking for typed repair commands, and acting lifeline commands need an allowed sender (batch 2)

## Summary of the change
The fourth One Decision Card car, stacked on car 3. It carries patch-batch2-remove-asks-v2.patch (change class correction), which answers the three findings in review-batch2-bulk.md. Rows D-064 (the rest, after the PIN part in an earlier patch), D-068, D-071 and D-074.

1. **Health notices lose their "Reply fix X" offers (D-064).** `formatCoherenceFailure` moves to module level in `src/commands/server.ts` and is exported for the test. Output-sanity, config damage, topic-registry damage and the version notice no longer offer "fix output", "fix config", "fix registry" or "restart". Config and registry damage are reported and the files are left untouched, and the version notice says the update takes effect at the next restart. The dashboard PIN case is gone, because the monitor sets the PIN itself and corrected checks are not sent. Two notices keep their command: "fix shadow" (its handler deletes files in the project folder, so a person decides) and "fix auth" (see item 7).
2. **System-review alerts lose "fix lifeline", "fix scheduler" and "fix telegram" (D-064).** `formatDoctorAlert` in `src/monitoring/SystemReviewer.ts` is exported for the test. Three of those commands had no handler.
3. **The "fix lifeline" and "fix output" handlers and the "fix lifeline" help line are deleted (D-064).** Nothing offers them any more. One only pointed the person to another topic, the other only re-ran a check.
4. **No automatic repair session (D-068, review finding 2, non-author harm finding).** v2 had the lifeline start its doctor session itself on a circuit break. Machine Stewardship named the real harm: that session can Write, Edit and Bash and writes a restart request, so an incorrect unattended repair could leave the server down with no tested way back. v3 removes the automatic start (and its once-per-outage latch) entirely. The circuit-breaker and long-outage notices start nothing; a person's `/lifeline doctor` still goes through `startDoctor()` with its existing one-at-a-time check.
5. **The lifeline notices carry no raw crash output, log paths, terminal commands or tmux attach text (D-068).** The circuit-breaker notice is one line from the exported `circuitBrokenNotice`. The doctor prompt line "Or tell the user to run /lifeline reset in Telegram." is removed. A failed start is logged and the person sees "I could not start a repair session."
6. **Acting lifeline commands need a sender on the Telegram allowlist when one is set (D-068, review finding 1).** The new exported `lifelineSenderAllowed` is checked at the top of `handleLifelineCommand`. Restart, reset, doctor and queue are refused with "Only the owner can use that lifeline command." for a sender outside a set allowlist. Status and help stay open. An empty or missing allowlist allows everyone, as today. Ids are compared as strings, the same way `TelegramAdapter.isAuthorized` does, so an owner id written to config as a string still counts.
7. **No automatic API token write (review finding 3).** `src/monitoring/CoherenceMonitor.ts` is not in this diff, so it is today's code. The missing-token notice keeps today's wording and its "fix auth" ask.
8. **The "keep watching" phrase detector is deleted and the pause line asks for nothing (D-071).** The server-side `onMessageLogged` wrapper that resumed every paused watch in a topic on a matching message is removed. The PromiseBeacon pause line reads "paused these updates after a long quiet". The agent still resumes a watch through the existing resume route.
9. **The Threadline hub post no longer asks for "open this" (D-074).** It reads "(Reply here if you want to weigh in.)".

### The three review fixes, checked in this diff
- Finding 1 (string owner id): present. `lifelineSenderAllowed` takes `readonly (number | string)[]` and uses `authorized.some(id => String(id) === String(fromUserId))`. The new test covers an owner id stored as a string (allowed) and a stranger against it (refused).
- Finding 2 (unbounded repair-session loop): closed by deletion. No automatic path starts the doctor, so nothing can loop. The long-outage source test now checks that the notice calls no `startDoctor`.
- Finding 3 (silent token write): present as a removal. No change to `src/monitoring/CoherenceMonitor.ts` in the diff, the `readiness-auth-token` notice keeps "fix auth", and the test asserts it.

## Decision-point inventory
- `handleLifelineCommand`: one added gate, `lifelineSenderAllowed`, before every lifeline command.
- `startDoctor`: the existing running-session check, kept; it now returns a line instead of sending text itself. Only `/lifeline doctor` calls it.
- `startDoctor`: the existing running-session check, kept; it now returns a line instead of sending text itself.
- `handleFixCommand`: two branches removed ("fix lifeline", "fix output"). Those texts now fall through to the existing unrecognized-command help list.
- The server's `onMessageLogged` "keep watching" detector: removed. The earlier hook it wrapped is left in place.
No other decision point is added or changed. The notice wording changes decide nothing.

## 1. Over-block
- Item 6: a person outside a set allowlist can no longer restart, reset, start the doctor or see the queue from the lifeline topic. That is the intended narrowing. The owner is on the allowlist (the main bot already requires it), ids are compared as strings, and an empty allowlist keeps everyone allowed, so the owner keeps the way back. None of the five harms.
- Item 4: an outage that the supervisor's retries cannot fix now waits for a person, as before this car. The notice no longer lists `/lifeline doctor`; it stays in `/lifeline help`. That is a slower repair, not one of the five harms.

## 2. Under-block
- Item 1: if the monitor ever fails to set a missing dashboard PIN, the uncorrected check now reaches the person as the raw check name and message (the default case), not a plain line. No credential and no wrong instruction, only technical wording. Dated follow-up (15 Dec).
- The release note's Evidence paragraph was corrected before publishing: it no longer claims a token-write test, and it names the "fix auth" test and the long-outage test that checks no repair session starts.
- Carried from the NOTES as dated follow-ups, not opened by this car: the server-side "restart" fix command has no sender check, the Telegram-token notice still names the config file, the PIN self-correction stores the PIN value in the coherence report, and the agent's instructions still mention the hub "open this" interception.

## 3. Level-of-abstraction fit
Every change sits in the module that already owns it: notice text in its existing formatter and the sender check at the single entry of lifeline commands. The new exports (`lifelineSenderAllowed`, `circuitBrokenNotice`, and the now-exported `formatCoherenceFailure` and `formatDoctorAlert`) exist so the test can drive them. No new module, route, store or setting.

## 4. Signal vs authority compliance
The change only removes authority. Strangers lose the acting lifeline commands, and the phrase detector that let any matching message resume watches is gone. No automatic repair session, restart, reset, config rewrite or token write is added.

## 5. Interactions
- The doctor's signed restart request still resets the breaker, as before; it runs only when a person starts the doctor.
- `circuitBroken` now ignores the crash-output argument the supervisor still emits. No supervisor change was needed.
- "fix lifeline" and "fix output" are still intercepted by the "fix " prefix and now reach the help list, which no longer lists "fix lifeline".
- Codex-only agents: unchanged; the doctor refuses to spawn when a person asks for it.
- The removed detector only wrapped the earlier `onMessageLogged` hook, so removing it leaves that hook as it was.
- No file here overlaps car 3's Work Board files.

## 6. External surfaces
Telegram text only: the coherence and system-review notices, the lifeline circuit-breaker and long-outage notices, the `/lifeline doctor` reply, the new refusal line for acting lifeline commands, the PromiseBeacon pause line, and the Threadline hub post. The "fix lifeline" and "fix output" chat commands are removed. One release note under `upgrades/next/`. No HTTP route, config key or stored state changes.

## 7. Rollback cost
Revert the one commit. Nothing is written to disk by this change, so a revert loses no data. After a revert the lifeline commands are open to any sender again and the notices offer their old commands.

## Class-Closure Declaration
- **Class:** unbounded-self-action
- **Closure:** n/a — this car adds no self-triggered action and removes one. The lifeline's circuit-breaker and long-outage notices start no repair session (the automatic start and its latch were deleted after the non-author harm finding); only a person's `/lifeline doctor` starts it, through the existing one-at-a-time check.
- **Other touched self-triggered paths:** the coherence and system-review notices (server.ts, SystemReviewer) lose their reply-command text only; the PromiseBeacon auto-pause keeps its existing threshold and only its final line changes (no ask); CollaborationSurfacer's hub post loses a typed phrase. None gains a new trigger, retry or loop.

## Second-pass review
**Reviewer:** Machine Stewardship. Round 1 (6123a326, message d8d7887b) named a real harm: the automatic repair session can Write, Edit and Bash and restart the server unattended (harm 1). v3 deletes the automatic start; CONCUR at a08da842 (8 Dec 23:08, message 30c08c1c): only a person's /lifeline doctor starts the repair session, and no other concrete risk was found. Only this section changed after the concurrence.
