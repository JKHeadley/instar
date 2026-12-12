**Change class:** correction — corrects: observed: two tool-call guards refused every call when they themselves failed, one refusing a read-only command, the push-lease guard read a placeholder token so it allowed every push, and the messaging check refused two status messages as spec handoffs because the same command copied or read a spec file — surface: tool-call guard hooks and the pre-message convergence check

# Side-Effects Review — guards pass on their own failure; push-lease guard reads a real token

**Version / slug:** `guards-fail-open-lease-token`
**Date:** `2026-12-12`
**Author:** `Echo`
**Second-pass reviewer:** cases 1-3: echo-fb-tu-read-guardsopen (non-author, assigned by Turns), CONCUR-WITH-FIXES 00:45 PT, fixes applied; case 4: Echo Gemini Support (non-author), delta CONCUR 03:00 PT, nit taken

## Summary of the change

Three generated PreToolUse hooks and the pre-message convergence check change.

1. `src/messaging/telegram-origin/OriginToolGuard.ts` (hook `telegram-origin-guard.js`, matcher `*`). An internal error used to end in "Telegram origin guard unavailable." and exit 2 for every tool. Now the classification runs inside a try; on a throw the guard classifies once more without the managed-profile list, refuses if that still recognises a Telegram send, and otherwise writes one line and passes. The outermost catch writes one line and exits 0. When the profile registry cannot be read, a browser tool call is refused only when its tool name or input contains "telegram"; other browser calls pass with one line. A tool event that is not an object passes.
2. `src/core/SigninProfileGuard.ts` (hook `signin-profile-guard.js`, matcher `*`). An unparseable event and any internal error now write one line and exit 0 instead of exit 2. The block that appended the contents of every `.js`, `.mjs`, `.cjs` or `.py` file named anywhere in a command containing `node` or `python` is narrowed to the one script an interpreter (node, python, bun, deno run) launches, directly after the interpreter word and its flags. Files a command only names (sed, cat, shasum, git diff, a `python -c` one-liner's argument) are no longer read. The launched script is found by a quote-aware scan of each simple command: after an interpreter word (and any environment prefix), the first word ending in a script extension, skipping flags and their values, unless an inline-code flag (-c, -e, -p, --eval, --print) comes first. That catches a quoted path (`node "dawn.mjs"`) and a flag with a separate value (`node --import tsx dawn.mjs`), the two forms the non-author read found missing from the first narrowing. (Narrowed by Echo Bugs after the build: the builder's first version removed the inspection entirely, which reopened `node script.mjs` aimed at a sign-in profile.) `canonical()` inside the hook returns the path as written for any resolve error, where it used to rethrow everything but "not found".
3. `getPrHandLeaseGuardHook()` in `src/core/PostUpdateMigrator.ts` (hook `pr-hand-lease-guard.js`, Bash). The token comes from `INSTAR_AUTH_TOKEN`, then the secret-store resolver (`instarCurrentToken` from `src/core/hookTokenRefresh.ts`), then the config value only when it is a non-blank string. The request goes through the shared `instarFetch`, so a refused token is retried once with the current one. No token found: exit 0 with one line.

4. `src/templates/scripts/convergence-check.sh` (run by `grounding-before-messaging.sh` before every Bash call, check SPEC_REVIEW_LINK; added 12 Dec at the Chief's request). The check treated any docs/specs/*.md path anywhere in the command as a spec being handed over, so a status message that said "review" plus a copy or read of a spec file in the same command was refused with "You're handing a spec over for review with no rendered ELI16 tunnel link". Two such refusals are on record (7 Dec 11:01 and 17:29 PT), and the Ladder Compass hit a third on 12 Dec. Now a spec path counts only when it sits in message text: the command is split on newlines and shell operators, and a segment whose first word (after VAR= prefixes and command/env/sudo/nohup/time) is a file command (cp, cat, sed, git, grep, node, python and the like) does not count. Words that are also ordinary English (more, open, test, file, find, sort, head, tail, less, cut, diff, touch, code) count as a file command only when a flag or a path follows them, so a message line such as "more detail in <spec path>" still counts as message text (the non-author read's nit). With no python3 the path counts, as before. The rest of the check (the review words, the rendered-link exemption, the agent-to-agent exemption, the pull-request branch) is unchanged. The installed copy is rewritten from the template on every update.

## Decision-point inventory

- Origin guard, own failure: was refuse-all, now pass unless a Telegram send is recognised.
- Origin guard, registry unreadable + browser tool: was refuse, now refuse only when the call names Telegram.
- Sign-in guard, unparseable event / internal error: was refuse, now pass.
- Sign-in guard, launch detection: no longer reads named files.
- Push-lease guard: token source; the allow/deny decision itself is unchanged and still the server's.
- Convergence check SPEC_REVIEW_LINK: a spec path that is only an argument of a file command no longer makes the command a spec handoff. A path in message text still does.

## 1. Over-block

The push-lease guard can now really refuse a push on a development agent with the feature in enforcing mode, where before it never could. That is the feature working as specified; dry-run mode still never refuses. The origin guard's registry-unreadable rule matches the word "telegram" anywhere in a browser call's input, so a browser call to a page about Telegram is refused while the registry is unreadable. That is narrower than before (every browser call) and ends when the registry is readable.

## 2. Under-block

This is the side that widens, on purpose.

- Sign-in guard: a script that an interpreter launches is still inspected (`node dawn.mjs whoami` still refused; the test keeps that). Newly passed: a command that only reads, hashes or lists a source file mentioning a launch. Remaining gap, unchanged from before: a launched script that imports the launch from another file, or a script started through a wrapper; the hook's header calls it a cooperative boundary, and `assertNotSigninProfile` re-checks inside instar's own browser code.
- Sign-in guard: while it is broken (internal error), automation aimed at a sign-in profile passes with one line.
- Origin guard: while its classifier is broken in a way the second attempt also hits, a Telegram send passes with one line. While the registry is unreadable, a browser call that reaches the managed Telegram profile without the word "telegram" in its input (for example through an alias path) passes.
- The one line goes to stderr with exit 0. Claude Code does not show that to the model, so the line is for a person or a log reader, not a signal the session acts on.

## 3. Level-of-abstraction fit

The changes sit in the generated hook bodies, which is where the refusals were made. The token order reuses the helper four other hooks already carry instead of a new resolver.

## 4. Signal vs authority compliance

Authority is reduced, not added: a guard's own failure stops being a block. The push-lease guard gains no authority of its own; it now reaches the server, which holds the decision.

## 4b. Judgment-point check

"Names Telegram" for a browser call under an unreadable registry is a word match, a deliberate coarse rule for a degraded state, erring toward refusal only for calls that mention Telegram.

## 5. Interactions

- The origin guard's text changes, so `originToolGuardDigest()` changes. `OriginInstallation` compares the installed file with the generated text, and the update rewrites the file, so enrolment stays true after an update. A session started before the update holds a proof for the old digest until its next challenge.
- The origin guard's extra stderr line does not disturb the native-hook proof reader, which only takes lines that begin with the proof prefix.
- The push-lease guard may now write to `.instar/state/hook-token-refused.jsonl` through the shared helper, one line per hook and session, no token in it.
- The secret-store read spawns the resolver (1 s limit) only on a `git push` command, only when the environment has no token.
- Codex sessions run the same two wildcard hooks from the same files, so they get the same behaviour.

## 6. External surfaces

Three new stderr lines and one removed refusal code (`invalid-tool-event`). No routes, no config keys.

## 7. Multi-machine posture

Machine-local hooks; each machine gets the new text on its own update.

## 8. Rollback cost

Revert the commit and update; hooks are rewritten on every update. No state or migration.

## Migration parity

`telegram-origin-guard.js` and `signin-profile-guard.js` are written unconditionally in `migrateHooks()` and in `init`; `pr-hand-lease-guard.js` is written unconditionally in `migrateHooks()` (it is migrator-only by an existing recorded exception). Existing agents receive all three on update with no new migration step.

## Seen before

Searched: guard refused message as spec handoff false positive | convergence check spec review link wrong refusal (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 ruling log (this case, with the Ladder Compass evidence file); 2026-12-12 memory note (SPEC_REVIEW_LINK regression cases: it must still fire on explicit sign-off requests); 2026-08-02 chat (two project checks refused unexpectedly when first run); 2026-12-04 memory note (review records for a waiting-link spec kept outside the repository)
Differs: the 8 Dec change exempted proven agent-to-agent sends from this check. This one is about a status message to the owner that is not a spec handoff at all: the spec path was only a file argument elsewhere in the same command.

## Conclusion

Ship after the tests have run green on a test machine and a non-author has read the under-block list above.

## Second-pass review (if required)

Not yet done. The author wrote this change and cannot be its second reader. The tests were written but not run on the build machine.

## Evidence pointers

- `tests/unit/telegram-origin/tool-guard.test.ts`: describe "the Telegram origin guard passes on its own failure".
- `tests/unit/signin-profile-guard.test.ts`: command-text-only decision, the read-only incident shape, unparseable event, internal error, unresolvable path.
- `tests/unit/pr-hand-lease-guard-hook.test.ts`: new file; stub server that checks the Authorization header.
- `tests/unit/hook-token-refresh.test.ts`: the push-lease guard added to the hooks that carry the refresh.
- Incident rows 22, 24, 26, 27 and 30 of the hook-refusals read of 12 December.

## Publisher path proof (Chief 06508730), checked from code and read-only state, no push attempted

Question: once the push-lease guard really reaches the server, can it refuse the EchoOfDawn publisher?

1. **The guard never sees the publisher's push.** The hook is a Claude Code PreToolUse hook on a session's Bash tool call. It acts only when that call's command text matches `\bgit\b[^\n;&|]*\bpush\b`. The publisher's `git push` is a line inside the `publish`, `publish-new` and `publish-group` scripts on the Laptop (line 29 of the shipped `publish`), run in that script's own process. No tool call carries it. A session starts a publish with `ssh laptop '…/echoofdawn-publisher/publish… <lane> <branch> <head> <tree> <old>'` or `ssh laptop 'bash …-publish.sh …'`. Tested against the hook's exact pattern: the publish, publish-new, publish-group and wrapped-script forms, a `git fetch … && …/publish-new …` chain, and a `gh api …/activity` actor readback all do NOT match. (Proof: a pattern run over six command forms on 12 Dec, 00:47 PT.)
2. **No lease exists to refuse with.** The server refuses only when ANOTHER topic holds a live lease on the same branch (`PrHandLease.evaluate`: deny on `live-foreign-lease` or `foreign-machine-within-ceiling`; everything else allows). Leases are created only when a session's own matching command is evaluated, and the push rule forbids direct pushes, so none are created. Read-only check on 12 Dec: `state/pr-hand-leases.json` does not exist on the Studio, the Mini or the Laptop.
3. **Only the Studio can refuse at all.** The route reads `monitoring.prHandLease.dryRun` on every call, defaulting to true. The Studio sets it false. The Mini and Laptop configs have no `prHandLease` block, so they stay in dry run, which always answers allow. Installing on the Mini first therefore proves the fail-open guards there but cannot exercise lease enforcement. The meaningful watch is the first publish after the Studio install.
4. **The residual case, closed in this car.** The match used to fire on any git command whose text later held the word "push" (for example `git -C repo log echo/push-x`), and that took a 30-minute lease for the session's topic. Both the hook and `canonicalPushKey` now require `push` to be git's subcommand, after only git's own options (`-C <dir>`, `-c <key=value>`, flags). Tests: `tests/unit/pr-hand-lease.test.ts` (reads naming a push branch derive no key; `git -C repo push` and `git -c … --no-pager push` still do). A non-author read raised it as a watch item (Turns 8a68b402).

**Undo (one line):** set `monitoring.prHandLease.dryRun` to true on the Studio, a Stewardship config write. The route re-reads it on every call, so no restart is needed, and the guard answers allow again.

## Check run by the author (not a test run)

The rendered sign-in hook body was run with node in a scratch folder against a registered fixture profile, 12 Dec 00:5x PT. Refused (exit 2): `node dawn.mjs whoami`, `node "dawn.mjs" whoami`, `node --import tsx dawn.mjs`, `cd . && node --no-warnings dawn.mjs whoami`, `FOO=1 node ./dawn.mjs`. Passed (exit 0): sed, shasum, cat, `git diff` and `ls` on the same file, `node -e "…"; cat dawn.mjs`, and the 00:15 incident shape (`python3 -c "…" file && sed … && shasum …`). 12 of 12 as expected. `node --check` passes on the rendered body. The unit files are still to run in the screen.

## Second-pass review

**Reviewer:** echo-fb-tu-read-guardsopen (independent non-author session, assigned by Turns), 12 Dec 2026 00:45 PT: CONCUR-WITH-FIXES. One fix was required before a publish go-ahead: the narrowed sign-in pattern missed a quoted script path and a flag with a separate value. It is fixed by the quote-aware scan above, with both forms in the unit test and in the author's check run. Token handling: no value printed or logged. The publisher command is not gated by the lease hook. Its watch item (the lease match firing on non-push git commands) is also closed in this car. Full read: the handoff note read-guards-fail-open-nonauthor.md.

**Reviewer (case 4, the convergence check):** Echo Gemini Support (echo-gemini-support), who did not write this change, 12 Dec 2026 03:00 PT, read tree 55709890 on ed8f7809 (the convergence-check hunk and its tests only): CONCUR, no named harm. It fails toward firing (no python3, an error or empty output keeps the path counted), and it can only remove a spec handoff the old check raised, never add one. The agent-to-agent exemption, the pull-request branch, the review words and the link exemption are untouched. Real handoffs still fire, and the installed copy is rewritten on every update. Nit taken after the read: ordinary English words in the file-command list count only when a flag or path follows, with two more tests (a message line starting with "more" still fires, head with a flag passes). This read covers case 4 only. Cases 1-3 stand on the reader above.
