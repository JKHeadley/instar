# Side-Effects Review — sessions and accounts survive the night (car 8: tagging survives moves-off; unbound sessions can be moved)

**Version / slug:** `sessions-and-accounts-survive-the-night`
**Date:** `2026-12-09`
**Author:** `echo-token-pacing (lander, owner of CMT-3403); patches by Ladder Observer helpers on 8 Dec 2026 (8a v2 by helper T); the refusal for WhatsApp, iMessage and app conversations and the CLAUDE_CODE_FRAMEWORK swap by echo-token-pacing on 9 Dec`
**Second-pass reviewer:** `echo-small-failures-big-delays (wrote none of car 8), harm-only pass over 9652a7e0..cb81a1a0 on 9 Dec 2026: concur`
**Change class:** `Change class: correction — corrects: observed: on 8 Dec 2026, with account moves switched off on one machine, new Claude sessions there started on the machine's expired default login and came up signed out — surface: new sessions start signed in when account moves are switched off`

The change class line above is confirmed by the owner and is byte-identical in the pull request description.


# Part A — new sessions keep a pool account when moves are off

## Summary of the change

One patch, `rung4-tagging-survives-rescue-off-v2.patch`: `src/core/UsageWallRescue.ts`, two test files, and its own release note. Turning automatic account moves off (`subscriptionPool.wallRescue.enabled: false`) also stopped new Claude sessions from being started on a subscription-pool account, so they fell back to the machine's default login. The switch now stops moves of running sessions only. New sessions are still started on a pool account with room whenever the pool has two or more usable accounts. An explicit `autoSwapOnRateLimit: false` keeps the old behaviour, and `pinSessionsToPool: false` still limits placement to avoiding a default login known to be at its limit.

## Decision-point inventory

- Which login a NEW Claude session starts on (`UsageWallRescue` spawn-account resolver) — modify — no longer tied to the moves switch.
- Whether a RUNNING session is moved — pass-through — still honours the switch.

## 1. Over-block

No block/allow surface. An operator who switched moves off in order to keep every session on the default login now gets pool placement for new sessions; `autoSwapOnRateLimit: false` restores the old behaviour.

## 2. Under-block

- `REVIEW-r4-rung4-patches.md` P2 row 7: with both switches off, the status line says "all spawns" while the resolver returns no account. A wrong status line only.
- P2 row 8: the file header, the spec and the CLAUDE.md template still say "one switch". Words only.
- P2 row 9: the locked-down reviewer call now also gets a pool login with the switch off; same account class as with the switch on.
- The reviewer's search for tests that set the switch covered the literal spelling only; a test that sets it through a variable was not looked for.

## 3. Level-of-abstraction fit

The change is in the one resolver every Claude session start already asks. No caller changes.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The account with the most room is chosen by the existing rule.

## 5. Interactions

- **Codex:** all four callers of the resolver are Claude-only branches; Codex uses its own resolver, untouched and still off with the switch. No Codex session can get a Claude account from this change (`REVIEW-r4` P2 row 3, harm 3 checked).
- **Explicit choices win:** a job's account pin and an explicit login passed by the caller still win (same row).
- **Moves:** an attempted move with the switch off still returns disabled (`REVIEW-r4` P2 row 4).
- **Existing test:** version 1 of the patch broke `tests/integration/usage-wall-rescue-spawn.test.ts` lines 121 to 128. Version 2 rewrites that test and adds one for `autoSwapOnRateLimit: false`. Use version 2 only.
- **Standing order tonight:** no account swaps on the M5, Mini or Laptop until the Echo Bugs fix (memory index line `project_no_swaps_m5_mini_laptop.md`, not re-read). This patch changes placement of new sessions, not moves, but the owner checks it against that order before installing.

## 6. External surfaces

Which subscription account a new session uses. No route, no new config key, no message to a person. No operator-facing action.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — no screen file is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each machine places its own new sessions on the accounts signed in on that machine. No notice, no durable state, no URL.

## 8. Rollback cost

Revert and ship a patch. No persistent state. Sessions already started keep the account they started on.

## Conclusion

With moves off, new sessions no longer fall back to a login that may be signed out. Open: Token Pacing's word that this is the fix for CMT-3403. No test had been run when this artifact was drafted.

## Second-pass review

**Reviewer:** echo-small-failures-big-delays
**Independent read of the artifact: concur.** "An unbound session is moved only after its conversation is confirmed readable in the target login (SessionRefresh.ts, the placeResumeTranscript check before any kill), and only if the kill actually happened. Jobs, confined, memory-bounded, non-Claude and person-facing conversations are refused with 'Nothing was stopped'. The restart types its follow-up into the session's own pane and sends nothing to any person. Part A only changes which pool login a new session is tagged with when moves are off. It moves no running session, and it ends the expired-default-login start that signed six sessions out. No named harm."
Follow-up named by the reviewer, not a hold: if the unbound restart throws after the kill, the session stays down until resumed by hand; the conversation is safe in the target login and the log line says how.

## Evidence pointers

- `rung4-sessions-and-accounts-survive-the-night.md` in the Ladder Observer handoff folder.
- Test results: Turns screen mcar8 (Mini, 9 Dec 2026) green except the framework-name ratchet (1103 -> 1106), fixed by using CLAUDE_CODE_FRAMEWORK; ratchet lint re-run: clean, 1103.



# Part B — a session with no chat attached can be moved at a usage limit

## Summary of the change

One patch, `rung4-move-unbound-sessions.patch`: `src/core/SessionRefresh.ts`, `src/commands/server.ts`, `tests/unit/SessionRefresh.test.ts` (8 tests by the landing index), and its own release note. A working session tied to no Telegram topic and no Slack channel could not be moved to another subscription account; at a usage limit the move was refused and the session sat stopped until someone restarted it by hand. Now an account move restarts such a session under the same name, in the same folder, on the same model, and reopens the same conversation under the account that has room. The move is refused, and nothing is stopped, when the session has no recorded conversation to reopen, when that conversation cannot be copied to the new account, or when the session is a scheduled job run.

## Decision-point inventory

- Whether an account move may restart a session with no topic and no channel (`SessionRefresh`) — modify — from always refused to allowed when a conversation can be reopened.
- The automatic move at a usage limit (`UsageWallRescue`, through the scheduler's refresh function) — pass-through — it now reaches more sessions.

## 1. Over-block

Refused, with nothing stopped: no recorded conversation, a conversation that cannot be copied, a scheduled job run, a confined tool list, another engine (release note, Evidence). A plain refresh of such a session still refuses, as before.

## 2. Under-block

Three open points from `REVIEW-r4-rung4-patches.md`, each needing a decision before landing (`LANDING-CARS.md`, car 8):

- **Row 6 (harm 2 adjacent, no data lost):** the old session is killed before the restart. If the restart then throws (overload admission, memory privacy unavailable, a tmux failure), nothing is running and nothing brings it back; there is one log line. The conversation file is intact in both logins. A session with a chat comes back on its next inbound message; this kind does not. Before the patch it would have sat at its limit instead. Smallest fix if wanted: one retry under its own previous login.
- **Row 7:** if the resumed session exits during startup, the existing fallback starts an empty session under the same name and the move still reports success. The same gap exists for sessions with a chat.
- **Row 9 (harm 4 adjacent):** "no chat attached" means no Telegram topic and no Slack channel. WhatsApp, iMessage, warm agent-to-agent and setup sessions also qualify and are now moved the same way. The server sends them nothing; the line typed into the session is the same one a move of a chat session types. This was not the stated aim.
- Row 14: if the second copy of the conversation fails, the restart resumes the first copy and misses the turns written between the two; they stay in the old login's file.
- Row 15: a kill that fails with no origin tracker still reports success; the restart then reuses the live pane and a move is reported that did not happen. Same for sessions with a chat.
- Row 13: not carried across the move: a model changed inside the session, thinking or effort settings, and the admission kind.
- Not read by anyone: whether the usage-limit signal reaches a session before its pane exits.

## 3. Level-of-abstraction fit

The move reuses the existing refresh path, its rate guard and the existing copy-not-move placement of the conversation file, and adds one respawn function for sessions with no chat.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface on messages or tools. It widens what an existing recovery action may restart; the refusals it adds are exact state checks.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point.

## 5. Interactions

- **Order (harm 2 checked):** refusals and the first copy of the conversation come before anything is stopped; then the work gate, the rate guard, the kill, login seeding, a second copy to catch turns written since the first, and the restart. A kill that returns false stops there with nothing restarted (`REVIEW-r4` P3 row 4).
- **Conversation file:** placed by copy to a temp file then an atomic rename. The source is never written, renamed or deleted (`REVIEW-r4` P3 row 5).
- **Messages to people (harm 4 checked):** the respawn for these sessions only starts the session and types one line into it. The "back" notice lives in the topic respawn path, which this path never reaches (`REVIEW-r4` P3 row 10).
- **Brakes (harm 5 checked):** per session, one rescue check per 10 minutes, a doubling back-off after a failed move up to 2 hours, held 24 hours after 5 failed moves, and 5 restarts per 10 minutes; per machine, 12 moves per hour. All keyed on the session name, which the restart keeps. Worst case a session that hits the limit again on each new account moves 6 times an hour, the same as a session with a chat (`REVIEW-r4` P3 row 11).
- **Other callers:** the stale-login restart in place now also works for these sessions on their own login (`REVIEW-r4` P3 row 12).
- **Standing orders tonight:** no account swaps on the M5, Mini or Laptop until the Echo Bugs fix, and no account moves of four named sessions without the Chief (memory index lines `project_no_swaps_m5_mini_laptop.md` and `project_no_moves_sbu_turns_odc_identity.md`, not re-read). This patch makes the AUTOMATIC move reach working sessions it could not reach before, including sessions of that kind. The owner checks it against both orders before it is installed anywhere.

## 6. External surfaces

Which subscription account a running session uses, and a restart of that session. No route, no config key. No message to a person. No operator-facing action.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — no screen file is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: a move restarts a session on the machine it runs on, between logins signed in on that machine, and copies the conversation file between those logins' folders on that machine. No notice, no URL. Durable state: the conversation file exists in both logins after a move.

## 8. Rollback cost

Revert and ship a patch. No persistent state to clean; a copied conversation file left in a second login is inert. A session left down by row 6 is restarted by hand, as before the patch.

## Conclusion

Background sessions stop sitting dead at a usage limit. Three decisions are open (rows 6 and 7 together, and row 9), and both standing orders on account moves must be checked before install. No test had been run when this artifact was drafted.

## Evidence pointers

- `rung4-move-unbound-sessions.md`, `rung4-sessions-and-accounts-survive-the-night.md` in the Ladder Observer handoff folder.
- Test results: Turns screen mcar8 (Mini, 9 Dec 2026) green except the framework-name ratchet (1103 -> 1106), fixed by using CLAUDE_CODE_FRAMEWORK; ratchet lint re-run: clean, 1103.

## Class-Closure Declaration (display-only mirror)

The commit hook's self-action pattern was run over the added source lines of this patch on 9 Dec 2026 and matched nothing (the added calls are named `killSession` and `spawnInteractiveSession`, which the pattern does not match), so the hook will not ask for a declaration.

In substance this patch widens a self-triggered action: the automatic move at a usage limit now kills and restarts sessions it could not touch before. Its bounds are listed under Interactions, Brakes. Owner's statement of its cap (echo-token-pacing, 9 Dec 2026): the widened move adds no new trigger and no new loop. It runs only through the existing usage-wall rescue, whose brakes all apply unchanged and are keyed on the tmux name, which the restart keeps: one rescue check per session per 10 minutes; after a failed move a doubling back-off up to 2 hours; a session held for 24 hours after 5 failed moves; at most 5 restarts per session per 10 minutes; at most 12 moves per machine per hour; the target is never the current account and must be under the soft limit. Worst case: a session that hits the limit again on every new account moves 6 times an hour, the same as a session bound to a chat. It refuses, with nothing stopped, job runs, confined sessions, sessions inside a memory boundary, non-Claude sessions, sessions with nothing to resume, and any conversation with a person over WhatsApp, iMessage or the app (CMT-3434 checks those by 10 Dec). Declaring `unbounded-self-action` in the trace is not done: the hook does not ask for it, and this statement is the record.

