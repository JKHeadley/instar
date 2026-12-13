# Side-Effects Review — dangerous-command guard fails closed

**Version / slug:** `dangerous-command-guard-fail-closed`
**Date:** `2026-12-07`
**Author:** `echo`
**Second-pass reviewer:** `echo-identity-and-security-levels (Identity), then a fresh reviewer subagent`
**Change class:** correction — corrects: observed: the built-in dangerous-command guard allowed commands it could not check (unreadable hook input, a non-integer safety level, level-2 exit before the merge gate, a gh pr merge gate that allowed on unreadable checks and never fired after ; or &&), reproduced against the installed guard on 2026-12-07; it also tightens the merge rules (repository named, no --admin, no push or source before a direct merge in one command) — surface: the dangerous-command guard hook (input and safety-level fixes in the template, init and migrator copies; merge-gate fixes in init and migrator)

## Summary of the change

The guard has three shipped copies. The input and safety-level fixes are in all three: `PostUpdateMigrator.getDangerousCommandGuard()` (updated agents, the live fleet copy), the `init.ts` inline copy (new agents) and `src/templates/hooks/dangerous-command-guard.sh` (setup template). The level-2 ordering and the merge-gate fixes are in the migrator and init copies only, because the setup template has no merge gate.

- **Input** (all three): unreadable or missing hook input, or a command that is not text, blocks with a reason.
- **Safety level** (all three): only an exact 2 counts as level 2.
- **Level-2 ordering** (migrator and init): the self-check prompt is emitted after every hard block.
- **`gh pr merge` gate** (migrator and init): rebuilt to fail closed. Any command mentioning `gh` and `merge` is parsed; only a plain `gh pr merge` with an established program, arguments, PR (number or URL), repository (`-R` or URL), host (github.com) and environment is admitted, and only on readable, all-passing checks. `--admin` is refused. (The v1 regex used `[\s]`, which is not whitespace in a macOS ERE; v3 has no regex trigger.)
- **Autonomous stop-hook wording** (migrator): the merge instruction now names `-R OWNER/REPO` and no longer suggests `--admin`.

New tests: `tests/unit/dangerous-command-guard-fail-closed.test.ts`. Spec: `docs/specs/dangerous-command-guard-fail-closed.md`.

## Decision-point inventory

- Guard input read: **modify**. Refuses on "could not read", where it used to allow.
- Safety-level selection: **modify**. A non-integer now means level 1, where it used to fall into level 2.
- Level-2 self-check: **modify**. Moved after the SQL rules and the merge gate.
- `gh pr merge` gate: **modify**. Better parsing; refuses on unreadable checks.

## 1. Over-block

- A shell-tool hook event whose JSON is malformed or missing, or that carries no command. Other tools' events (MCP calls, Codex `exec` with a string input) pass whatever their shape, so Codex's catch-all hook is not affected. Without a working python3 the event is read with node; only if neither runs is every shell command refused, and the message names that cause.
- `gh pr merge` when `gh pr checks` cannot be read (offline, auth failure, rate limit). The merge used to proceed blind; now it waits. `gh pr merge N -R OWNER/REPO --auto` stays available as the documented path (GitHub merges once the repository's required checks pass).
- `gh pr merge <branch>` and the no-selector current-branch form: refused; name the PR by number or URL.
- A check with an empty state used to count as passing. It now refuses, because GitHub reports a real state for every check.
- A command with an unbalanced quote that mentions `gh pr merge`. The shell would reject it anyway.
- A PR with no checks at all is now refused by a plain `gh pr merge`; `gh pr merge N -R OWNER/REPO --auto` merges it under the repository's required checks.
- `gh pr merge --auto` now needs the same explicit target as a direct merge (PR number or URL, and the repository). `--disable-auto` alone needs none; combined with `--auto` it is refused as conflicting. Repositories without CI pay one flag.
- Every plain `gh pr merge N` without `-R OWNER/REPO` (or a PR URL) is refused: the repository is never inferred from the folder. Adding `-R` clears it.
- `gh pr merge --admin` is refused even on green checks, and with `--auto` (Identity 35f748c5); use `.instar/scripts/safe-merge.sh` or `--auto`.
- A merge run through any wrapper or interpreter (`command`, `env`, `xargs`, `bash -c`, `eval`, `sudo`, `npx`, ...), by full path, or with an assignment or `export` earlier in the command is refused.
- Text that holds both `gh` and `merge` passed as one argument to a program outside the inert list (for example `python3 -c "...gh pr merge..."`, `sed "s/gh pr merge/x/"`) is refused; the message says to rephrase or use a file. Commit and tag messages, the arguments of gh subcommands that cannot merge (PR titles, bodies, comments, searches) and `echo`/`printf`/`grep`/`rg` arguments pass. A heredoc line that reads as a merge command is checked as one, unless the heredoc has a quoted marker and is read, as the only command in the input, by cat/tee, git commit/tag, or gh pr/issue create, edit, comment, review, close or reopen.
- New tightened rules (behaviour changes, not only could-not-check cases): a `git push` or `source` earlier in the same command as a merge; a function named gh; `GH` in capitals; a `$( )` with gh and merge inside or after it; `gh api` with merge in it (including GraphQL `mergePullRequest`); a pin that is not a full SHA or does not match the head; a lookup that has not answered within 4 seconds; `xargs`/`parallel` building a gh command; a gh subcommand that may run an alias or extension in a command that mentions merge; merge text piped into `gh api` or in a heredoc gh reads; a shell event (any letter case, so Pi's `bash` too) without a command.
- An unknown `gh pr merge` option is refused rather than guessed at.
- Round 13 (GPT, 2026-12-07), two accepted over-blocks of the heredoc scan, both refusing a harmless command and never admitting a merge: (1) a quoted heredoc whose body mentions merge, read by `cat`, followed later in the same command by an unrelated pipe or redirection (`cat <<'NOTE' ... NOTE` then `printf done | wc -l`): the capture rule looks at the whole command outside the bodies, so the later pipe makes the body count as possibly run; (2) `<<` used as a left shift inside `$(( ))` in a command that mentions gh and merge: the scan has no arithmetic context, reads it as a heredoc with no terminator, and refuses. Rephrase or split the command. Narrowing either would need the scan to model which command a pipe or an arithmetic expansion belongs to; for a fail-closed guard the coarser rule is the safer side.

## 2. Under-block

- A merge hidden from the command text: a script file that runs `gh pr merge`, a shell alias or function defined in an earlier tool call (Claude Code does not keep those between calls), a symlink to gh under another name, or a merge spelled without the word merge (for example a GraphQL mutation in a file). A command-text guard cannot see these.
- The merge gate checks the PR's current checks, not the exact head that will be merged. That race existed before; `--match-head-commit <sha>` closes it for a caller who pins the head.
- With `--auto` the guard checks the target only; GitHub decides on the repository's **required** checks, which may be fewer than every reported check.
- The guarantee is limited to the supported command form (a plain `gh pr merge` in the command text).
- Commands built at run time (`eval "$x"`, a script file) are outside what a command-text guard can see. Unchanged.
- Round 14 (second-pass reviewer, reproduced): before the fix, a quote inside a `#` comment on an earlier line hid a later `gh pr merge ... --admin` (or a red merge) inside one quoted argument to `echo`, `printf`, `grep` or `rg`, and it was admitted unread. Fixed in both installed copies: a shell comment in a gh-and-merge command is refused. Over-block: a gh-and-merge command that carries a comment (for example `gh pr merge 5 -R o/r --squash # ship it`) is refused; remove the comment.
- The setup template still has no merge gate. That was its design before this change too; the migrator copy replaces it on the first update.

## 3. Level-of-abstraction fit

The PreToolUse hook is the right layer: it is the authority that sees every shell command before it runs. No smarter gate exists that this should feed instead. The external-operation gate covers a different class (outbound operations).

## 4. Signal vs authority compliance

The guard already holds blocking authority. Most new blocks fire where the authority could not perform its own check. The tightened merge rules are new refusals: each closes a way a checked-looking merge lands a different PR, repository or head than the one checked, each names its one-line remedy, and `--auto` stays open for every case. Before, it abstained silently, which handed the decision to nobody. The merge gate's regex parsing becomes a tokenizer, which is less brittle.

## 4b. Judgment-point check

No competing-signals decision point is added. "Could not read the input" is a floor, not a judgment.

## 5. Interactions

- **`external-operation-gate` and coherence check** (`git push` and similar): unchanged and still before the risky loop.
- **SQL literal-data carve-out** (`sql_command_is_literal_data`): unchanged. It now also runs for level-2 agents when a level-2 pattern matched first; before, the early exit skipped it.
- **Force-with-lease carve-out:** unchanged.
- **Existing tests:** gh-pr-merge-gate (updated: its merges name `-R o/r`, the current-branch case now expects a refusal, a new case refuses `--admin` on green checks and with `--auto`, and the structural check looks for the v3 markers), sql-parity, command-context, database-rules, force-with-lease, flags-between, literal-credential, pretooluse-parity and codex-dangerous-command-block must stay green. They run in the Studio commit turn.
- **Codex:** reads stdin JSON `tool_input.cmd`. Still accepted.

## 6. External surfaces

Agents see new BLOCKED messages: "could not read this command", "could not tell which PR", "could not read the checks for PR #N". Each one names the next step. Nothing is sent to users.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: the hook runs on whichever machine runs the session. Each machine receives the new copy through its own update (PostUpdateMigrator rewrites the hook on every update), so the fleet converges as machines update.

**Status surfaces:** none changed.

## 8. Rollback cost

A hot-fix release restoring the previous text. The migrator rewrites the hook on every update, so a revert propagates the same way. No data or state migration, and no repair to agent state.

## Conclusion

This closes four fail-open paths in the fleet's main shell-command authority without adding new pattern blocks. It is ready for Identity's review, then the full guard test set in a Studio commit turn.

## Seen before

Searched: dangerous command guard allows when input unreadable | guard fails open on empty input | merge gate bypass with quoted operator or hidden admin (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 ruling the Chief ruling log (CONCUR exact (crash table checked against source; final synchronous marker check covers a…); 2026-12-06 open PR #4309 (feat(engines): Pi sessions and jobs run Instar's dangerous-command guard); 2026-12-07 memory learning_precompact_2026-12-07T23-43-46-009Z_dcg-settings-stdin-regression.md (To test the installed dangerous-command guard end to end, run the actual settings hook th…); 2026-08-18 chat a conversation (…because the direct session route does not work on you: two messages I sent that way are …)
Differs: #4309 (open) makes Pi engines run the guard; it touches none of this change's files (template, init, migrator), so the two do not overlap. The 7 Dec memory is this change's own test lesson (drive the real settings hook end to end), which its smoke follows. The 12 Dec ruling and the August conversation are unrelated. No earlier change made the guard refuse on unreadable or empty input, or closed these merge-gate shapes.

**Screen 996 (13 Dec 2026 13:04 PT) was red on two test-only causes, both fixed:** (1) the unit test's destructive example was a delete of a scratch subfolder, which main's anchor check (landed after this test was written) now deliberately allows in the installed copies; the example is now a delete of the current folder, which every copy refuses. (2) main's Codex integration test asserted that garbage stdin is allowed (exit 0), which is the exact fail-open this change closes; it now asserts a refusal with the reason. No guard code changed.

## Second-pass review (if required)

**Reviewer:** a fresh reviewer subagent (independent, given the code and this artifact, not my conclusions), 2026-12-07 20:58 PT; then Identity on the final tree. Identity and Security Levels, an independent session that wrote none of this change, 13 Dec 2026 14:24 PT: CONCUR on the final guard tree after verifying screen 1017 (e2f4394f) against the Mini receipt: all 357 fail-closed, 11 merge-gate, 269 PR-description and 32 Codex integration cases passed, including the malformed-input refusal; all 12 guard paths unchanged. Screen 1017 GREEN 14:25 PT (unit 19295/19298, 3 pending outside these suites; integration 334/334; e2e 181/181; tsc and lint rc 0). One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 14:53 PT: CONCUR on a one-member group: the dangerous-command guard fail-closed change (e2f4394f) unchanged from its screened tree; screened GREEN in screen 1017, tsc-1017 rc 0.
**Independent read of the artifact:** Concern raised: a quote inside a `#` comment hid a later merge (reproduced on the rendered migrator copy; init identical). Fixed (round 14, `has_comment` in both copies), rechecked on both rendered copies: both reviewer shapes and a trailing comment refuse; a `#` in a quoted subject, `${#x}` and a `#` line in a quoted heredoc body pass; merge smoke 242/242 and input checks unchanged. The reviewer found questions 1 and 3-8 accurate and judged the change class `correction` right. Re-review of the fix (same reviewer, 21:04 PT): **Concur with the fix.** Both copies re-rendered from the working files (merge-gate Python byte-identical); 13 further bypass attempts refused (comments after `{`, `!`, a tab, backslash-newline, CRLF, `$'a\'b'`, `;#`, `&&#`, `|#`, `(#`, around heredoc lines, inside `$( )`); the two admitted shapes (`a\ #'` and `${x#'`) are not comments to bash either, confirmed by running them. Change class `correction` stands.

## Evidence pointers

- Sweep finding: `.instar/state/handoffs/gap-fixes-go-live/sweep/report-mini-m5.md` items 3-5.
- Smoke results (7 Dec): the live Studio guard allowed unreadable input, no input and level null (exit 0), and failed 10 of 16 merge-gate cases and the level-2 chain. Every repaired copy passes all of them.
