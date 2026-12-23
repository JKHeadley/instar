---
title: "Dangerous-command guard fails closed: unreadable input, odd safety levels, level-2 ordering, and the gh pr merge gate"
slug: "dangerous-command-guard-fail-closed"
author: "echo"
parent-principle: "Structure beats Willpower; Signal vs. Authority (docs/signal-vs-authority.md)"
eli16-overview: "dangerous-command-guard-fail-closed.eli16.md"
status: "converged"
approved: true
approved-by: "echo (own converged spec; no CODEOWNERS path, not constitution; read the convergence report incl. round 14, 2026-12-07 21:03 PT; repair under Chief of Staff 9c611891 / 2ffeb6ed item 4)"
parent-spec: "Bash 3.2 gate-and-publish sweep (Chief of Staff 9c611891, repairs 2ffeb6ed item 4: built-in dangerous-command-guard, product source PR by Tue 8 Dec 17:00)"
review-convergence: "2026-12-08T05:02:08.002Z"
review-iterations: 14
review-completed-at: "2026-12-08T05:02:08.002Z"
review-report: "docs/specs/reports/dangerous-command-guard-fail-closed-convergence.md"
related-work-review-sha256: 964258ac2a6ed9a9bc9a94565ec411c9f1f78edbc0cc461c0fa93e7f397a352d
cross-model-review: "codex-cli:gpt-6.2-astra (13 rounds; round 13 precision findings only) + second-pass round 14"
---

# Dangerous-command guard fails closed

## Problem

The built-in `dangerous-command-guard.sh` is the PreToolUse hook that blocks destructive shell commands for every
instar agent. A Bash 3.2 sweep of gate scripts (7 Dec 2026) found it **lets a command through whenever it cannot
check it**. Every case was reproduced against the live installed copy on the Studio:

1. **Unreadable input.** With no argument, the guard parses the hook event from stdin. A parse failure, or no stdin,
   produces an empty command, nothing matches, and it exits 0. Any command whose event cannot be read is allowed.
2. **Safety level that is not an integer.** `safety.level: null` reads as `None`, and `"2a"` reads as text. Both
   make `[ "$SAFETY_LEVEL" -eq 1 ]` error out. The error is false, so the level-2 branch runs and approves a command
   that level 1 would block.
3. **Level 2 skips later checks.** The level-2 branch prints its self-check prompt and exits 0 inside the
   risky-pattern loop, before the SQL rules and the `gh pr merge` gate run. So `git reset --hard && gh pr merge 12`
   merges a PR with red checks on a level-2 agent.
4. **The `gh pr merge` gate fails open.**
   - If `gh pr checks` fails or prints something that is not JSON, the result is empty and the merge is allowed.
   - A PR number placed after flags (`gh pr merge --squash 12`) is missed, so the gate checks the current branch's PR instead.
   - An `--auto` token anywhere in the command exempts every merge in it.
   - **The gate misses a merge after `; `, `&& ` or `|| ` with a space.** Its detection regex `[;&|(\s]` puts `\s` inside a
     bracket expression, and macOS's ERE reads that as the two characters `\` and `s`, not as whitespace. So
     `cd x; gh pr merge 12` and `a && gh pr merge 12` were never gated.

## Where the guard lives

There are three copies, and they differ on purpose (SEC-043 keeps the plain-SQL ask-first rules out of updated agents):

- `src/core/PostUpdateMigrator.ts` `getDangerousCommandGuard()`: rewritten into every existing agent on each update.
  **This is the live copy across the fleet.**
- `src/commands/init.ts` (inline, around line 4507): new agents.
- `src/templates/hooks/dangerous-command-guard.sh`: the setup template (argument input only, no merge gate).

Merging the copies into one is NOT part of this change: it would change which rules each agent has (SEC-043). Each
copy is fixed in place, and a single test file runs every behavioural case against every shipped copy.

## Change

1. **Input** (all three copies). If the argument is empty, the event is parsed from stdin. It is refused (exit 2, with
   the reason) when the JSON cannot be read or is not an object, or when a **shell tool** event (`tool_name` bash,
   exec_command, shell, local_shell or run_shell_command in any letter case, so Claude's `Bash` and Pi's `bash` (#4309)
   both count) lacks `tool_input` as an object holding `command` or `cmd` as text. An event naming no tool keeps the
   earlier compatibility rule: with no `tool_input`, or a `tool_input` object without a command, it has nothing to check
   and passes, but a `tool_input` that is not an object or a command that is not text is refused. Another tool's event
   (an MCP call, Codex `exec` with a string input, Read) has no shell command to check and passes whatever its
   `tool_input` shape, as today: Codex installs this guard on every tool call. One rule applies before the tool is
   classified and so covers every event: an object `tool_input` holding both `command` and `cmd` as text with
   different values is refused, because nothing tells the guard which of the two a shell would run. This is kept on
   purpose (round 8); its only cost is a non-shell tool that sends both fields with different text. The event is read with python3; when
   python3 cannot run (missing, or the Windows store alias), it is read with node, which instar needs anyway, and only
   if neither runs is the command refused, with a message naming that cause.
2. **Safety level** (all three). After the read, `case "$SAFETY_LEVEL" in 2) ;; *) SAFETY_LEVEL=1 ;; esac`. Only an
   exact `2` relaxes. Anything else, including an unreadable config, is level 1, the stricter level.
3. **Level-2 ordering** (migrator and init). The level-2 branches record the first matching pattern and `break`.
   The self-check prompt is emitted at the very end, after the SQL rules and the merge gate have run. Level-1
   behaviour is unchanged. The template copy has no checks after its risky loop, so it needs no change here.
4. **`gh pr merge` gate** (migrator and init), v3 after Identity b3f8aa17 and ae24ce62. The rule: **a merge is admitted only when its program, arguments, PR, repository, host and environment are all established from the command text; anything else that could be a merge is refused.**
   - **Recognition is not a text trigger.** Any command that mentions `gh` goes to the parser, which goes on only when a dequoted word contains `merge` anywhere (case-insensitive), so `mer''ge` and GraphQL `mergePullRequest` are seen. Before splitting, backslash-newline pairs are removed (as bash does), and heredoc bodies are handled by ONE rule, the heredoc scan under "a heredoc that runs" below (round 12: the earlier two-shape template is now only a special case of it, kept for the one form the scan does not read, a `$(cat <<'EOF' ... EOF)` substitution, which becomes one data word). Every heredoc body is cut out before splitting, the way bash reads it (round 11: left in, a body's apostrophes made shlex join the lines between two heredocs and hide a real merge there); see "a heredoc that runs" below. The command is then split with Python `shlex` into simple commands at `; & | ( )` and newlines. A token made only of punctuation is split into the operators bash reads (`;>` is `;` then `>`, `&&>` is `&&` then `>`), because shlex glues neighbouring punctuation and the glued token hid the separator before a merge (round 11). Redirections are dropped, except a here-string (`<<<`), whose text stays a word of its command; leading reserved words (`if`, `then`, `{`, `!`, ...) are dropped. Text holding gh and merge piped into a shell or interpreter (`echo '...' | sh`) is refused.
   - **Program identity.** Only a simple command whose program is exactly `gh` and whose next words are `pr merge` is a recognised merge. Refused when the command also mentions merge:
     - `gh` given by path (`/opt/homebrew/bin/gh`);
     - a program name with shell expansion (`$GH`);
     - any program other than `echo`, `printf`, `grep` or `rg` that is given `gh` as a word with `merge` after it (an unlisted wrapper such as `/usr/bin/time` or `taskpolicy` is caught by this rule, not by a list);
     - in particular, any wrapper or interpreter that could run it: `command`, `builtin`, `exec`, `env`, `sudo`, `nohup`, `nice`, `timeout`, `xargs`, `eval`, `sh`/`bash`/`zsh` and other shells, `source`/`.`, `watch`, `parallel`, `script`, `find`, `ssh`, `tmux`, `make`, `npx`/`npm`/`pnpm`/`yarn`, and others in the list;
     - any `gh` command other than `gh pr merge` that mentions merge (for example `gh api .../pulls/N/merge`);
     - backquote substitution;
     - a shell comment: a `#` that starts a word outside quotes, as bash reads it (round 14). Bash ignores the rest of that line, but the tokenizer does not, so a quote inside a comment could make the next line's merge read as part of one quoted argument to an inert program. The comment is refused, not stripped, so a wrong reading can only over-block. A `#` inside quotes, in `${#x}`, or on a line of a heredoc body that is data is not a comment.
     A program outside an inert list (`echo`, `printf`, `grep`, `rg`) given a single argument that holds both `gh` and `merge` (for example `python3 -c "...gh pr merge..."`), or given `gh` as a word with `merge` after it, is refused. Two kinds of text are data, never refused for mentioning merge: the `-m`/`--message` values of `git commit` and `git tag`, and every argument of the gh subcommands that cannot merge (`pr create|edit|comment|review|list|view|checks`, `issue`, `search`, `run`, `repo`, `release`, `label`, and similar). `gh api` with merge anywhere in it (including a GraphQL `mergePullRequest`), and `gh alias`, `gh extension` or an unknown subcommand that mentions merge, are refused. A heredoc line that reads as a merge command is checked as one; such notes go in a file. Every text refusal says: rephrase, or put the text in a file and pass it with `-F` / `--body-file`.
   - **Argument boundaries.** Known value flags (`-b/--body`, `-F/--body-file`, `-t/--subject`, `-A/--author-email`, `--match-head-commit`) take exactly the next word, and a value flag without a value is refused. Known boolean flags (`--auto`, `--disable-auto`, `-d/--delete-branch`, `-m/--merge`, `-r/--rebase`, `-s/--squash`, combined short forms such as `-sd`) are accepted. **Any other option is refused.** So are a second selector and a selector with shell expansion.
   - **Selectors.** Exactly two forms are accepted: a PR number (`1234`), or `https://github.com/OWNER/REPO/pull/N`. A branch name and the no-selector current-branch form are refused.
   - **Repository and host.** The repository must come from `-R/--repo OWNER/REPO` (or `github.com/OWNER/REPO`) or from the PR URL. It is never inferred from the working folder. Refused: a URL whose repository differs from `-R`; two different `-R` values; any other host in `-R` or the URL; and a `GH_HOST` in the guard's environment that is not `github.com`. The guard's own lookup runs as `env -u GH_REPO GH_HOST=github.com gh pr checks N -R OWNER/REPO`.
   - **Environment.** An assignment attached to the merge (`GH_HOST=x gh pr merge`, `PATH=... gh pr merge`) is refused. So is any shell-state change earlier in the command: an assignment-only statement, `export`, `unset`, `set`, `declare`, `typeset`, `local`, `readonly`, `alias`, `hash`, `shopt`, `enable`, `trap`.
   - **Constructs that change what runs.** Refused when gh and merge appear with them: a `$( )`, `<( )` or `>( )` substitution with gh and merge inside or after it (a substitution runs wherever it sits: inside quotes, a flag value, a redirect target); a function named `gh` (`gh() {...}`, `function gh`); `source` or `.` earlier in the command; `gh` in any other letter case (`GH`, which runs gh on a case-insensitive disk); and, before a direct merge, a `git push`, `gh pr update-branch` or `gh api` call earlier in the same command, because the checks read now would not be for the head that merges (push first, merge in a later command; `--auto` reads no checks and is not affected). A gh pr command is exempt as text only when its subcommand comes right after `pr` and cannot merge; `gh pr -R o/r merge 5` is refused (write merge right after gh pr). A PR body built with `$(cat <<'EOF' ...)` that says merge but not gh passes.
   - **Pinned head.** With `--match-head-commit <sha>` (a full 40-character SHA, else refused), the guard reads the PR's head before and after reading its checks and requires both to equal the pin; GitHub then refuses the merge if the head has moved. `gh pr checks` reports no commit SHA, so this ties the checks to the pin only up to a head that moves away and back between the two reads; that needs two deliberate force-pushes within seconds and is in the deliberate-evasion class below, not the confused-session class this guard targets.
   - **Time limit.** All lookups for one command share a deadline 4 seconds from the start of the hook, enforced by perl, which runs gh in its own process group and kills the whole group on expiry, so a child holding the output pipe cannot stretch the wait (macOS has no `timeout`). Measured: a hung lookup is refused in about 4.3 seconds. A lookup that has not answered is refused, because an engine that kills a slow hook lets the command run (Codex kills at 5 s).
   - **Decision record.** Each merge-gate decision appends one line, `{"t":..., "event":"merge-refused"|"merge-admitted"}`, to `.instar/logs/dangerous-command-guard.jsonl`, with no command text. A failed write never changes the decision.
   - **Option policy against repository protections.** `--admin` is refused in every form, including with `--auto`, because it bypasses branch protection, and the guard cannot establish authorship, the exact head, approvals or the repository's other controls (Identity 35f748c5). The sanctioned paths are `.instar/scripts/safe-merge.sh` (which reads the repository's rules live and is the dedicated guarded route for an authorized admin merge) and `gh pr merge N -R OWNER/REPO --auto`.
   - **`--auto` needs the same explicit target.** A PR number or URL and the repository (from `-R` or the URL) are required, exactly as for a direct merge; the program, option, environment and `--admin` rules apply too. The only difference is that the guard does not read the checks itself: with `--auto`, GitHub merges the PR once the repository's **required** checks and protections are satisfied. That is the repository's own policy, which may require fewer checks than a direct merge here (where every reported check must pass). `--disable-auto` alone needs no target, because it can only stop a merge; `--auto` and `--disable-auto` together are refused as conflicting, before that exception applies.
   - **Every lookup's exit status counts.** `gh pr checks` passes only on exit 0 with a readable, non-empty list in which every state is SUCCESS, SKIPPED, SKIPPING or NEUTRAL. A failed lookup is refused even when it printed parseable output. A PR with no checks at all is refused; `gh pr merge --auto` remains the path for it.
   - **Reference copy.** `src/templates/hooks/dangerous-command-guard.sh` gets the input change and the safety-level rule. It has never carried a merge gate, and nothing installs it.
   - **Shipped wording.** The autonomous stop-hook text in `PostUpdateMigrator.ts` that told agents to run `gh pr merge <PR#> --squash` (and to add `--admin`) now says `gh pr merge <PR#> -R OWNER/REPO --squash`, with `--auto` when protection is waiting, and no longer suggests `--admin`.
   - **What the guarantee covers.** The guarantee is limited to the supported command form: a plain `gh pr merge` written in the command text the hook receives, and to hook runs that complete. A hook that the engine kills or that stalls (for example on a hung disk write of the decision record) returns whatever the engine does with a dead hook, which the runner-failure work owns (initiative feedback-417fdaca); the merge-time lookups are bounded at 4 seconds so a normal run completes inside the 5-second Codex limit. Out of reach of a command-text guard, and documented as such:
     - **indirect execution:** a script file that runs `gh pr merge`, a renamed or symlinked gh, a merge built at run time inside another program's input, or a merge without the word merge (for example a GraphQL mutation read from a file);
     - **the head race:** without a pin, the checks are read for the PR's head at hook time, and a push from elsewhere between that read and the merge lands an unchecked head. This race existed before this change. With `--match-head-commit <sha>`, the guard ties the checks to that head (read before and after) and GitHub refuses the merge if the head moved, so the race is closed for pinned merges.
     - **deliberate evasion:** the guard defends against a confused session writing an ordinary merge, not one set on hiding a merge (text assembled at run time, `g\h`, `mer${_u}ge`, `$'\x6d'erge`, an alias defined in an earlier call). The repository's branch protection is the boundary against deliberate bypass, which is why `--admin` is refused.
     - **a heredoc that runs:** the authoritative rule is the heredoc scan described at the end of this item; every heredoc goes through it. Before it, one narrower template is tried for the substitution form only (shape B below; shape A is a strict subset of what the scan accepts and gives the same answer). The template reads two exact whole-input shapes line by line the way bash 3.2 reads them (rounds 3 to 9 showed that reproducing bash's heredoc parsing case by case keeps missing cases, so the rule is a template, not a parser):
       - (A) the first line is `READER ... <<'M'`, the last line is exactly `M`, and nothing follows it;
       - (B) the first line is `READER ... "$(cat <<'M'`, the next-to-last line is exactly `M`, and the last line is exactly `)"`.
       Both shapes also require: no carriage return and no backslash-newline anywhere in the input; exactly one `<<`; a single-quoted marker; no metacharacter or expansion before the operator (no dollar sign, backquote, backslash, `#`, `;`, `&`, `|`, `<`, `>`, `(` or `)`), with balanced quotes; no body line starting with `M` (bash 3.2 also ends a body at `M)` inside a substitution); and, in shape B, no parenthesis, quote, backquote, dollar sign or backslash in the body, because bash 3.2 scans a substitution for its closing parenthesis. The reader is allowlisted: `cat` or `tee` (shape A); `git commit` or `git tag` without `-c` or `!`; `gh pr` or `gh issue` with create, edit, comment, review, close or reopen right after; and in shape B also echo or printf. Every other input, including `<<-`, a double-quoted or unquoted marker, a pipe, a redirection, a second command, or text after the terminator, goes through one quote-aware scan that reads heredocs as bash does: an unquoted `<<` or `<<-` outside a comment starts a heredoc, and at the end of that line the following lines up to a line that is exactly the marker (leading tabs removed for `<<-`) are its body. Every body is removed from the text that is split into commands; the header line and everything after the marker line are checked as usual. A body is data only when the command that owns the operator is an allowlisted reader (`cat`, `git commit`/`git tag`, the gh pr/issue text subcommands; not `tee`), that command has no pipe, redirection or substitution, and the body cannot expand (a quoted marker, or a body without `$(` or a backquote). A text reader only prints its body, but that output can still run if something captures it, so no body is data when the rest of the command, outside every body, holds a pipe, a redirection, a parenthesis, a brace, a backquote, `coproc` or `function` (round 12: `( cat <<'X' ... ) | sh` and `x=$(cat <<'X' ...); eval "$x"` carry the body to a shell on a later line). Any other body that mentions merge, in a command that mentions gh, is refused (`bash <<EOF`, `cat <<'EOF' | sh`, `tee run.sh <<'EOF'`, `cat <<'EOF' > m.sh`, an unquoted body with `$(...)`). A heredoc the scan cannot read (an unterminated body, an expansion in the marker, an unclosed quote) in a command with gh and merge is refused. The commonest forms an agent writes (a commit message or PR body through `-F - <<'EOF'`) are shape A. A message that mentions both gh and merge and does not fit (for example a `$(cat <<'EOF')` commit message containing parentheses) is refused with the remedy: send it through `-F - <<'EOF'` or a file. `xargs` or `parallel` building a gh command, and a gh subcommand that may run an alias or extension (anything outside gh's text and settings subcommands) in a command that mentions merge, are refused. gh reading any heredoc that mentions merge (other than those text subcommands), and text mentioning merge piped into `gh api`, are refused, because `gh api graphql` sends its input as a request.
     - **other hosts:** github.com only. A GitHub Enterprise host is out of scope; such an agent merges through safe-merge or the web.

## Signal vs authority

The guard is an authority: it blocks. This change does not add new brittle blocking patterns. It closes cases where
the authority silently abstained because its own inputs were unreadable. The added blocks are of three kinds, each with a message
that says what happened and what to do: invalid input (an event or command the guard cannot read), a lookup failure
(the checks or head cannot be read in time), and policy refusals (`--admin`, an unnamed repository, an ambiguous
shape). The policy refusals are deterministic by design, under the principle's exception for irreversible actions:
a merge cannot be undone, so a fixed rule here is the boundary, not a brittle filter in front of a smarter gate. The
guarantee covers hook runs that complete; a hook the engine kills or that never returns is the runner-failure work
(initiative feedback-417fdaca). The merge gate's new parsing replaces a regex
with a tokenizer, which is less brittle than what it replaces.

## Acceptance

`tests/unit/dangerous-command-guard-fail-closed.test.ts` runs under `/bin/bash` against the migrator, init and
template copies. Cases:

- unreadable stdin; no input; a non-text command; readable destructive and harmless commands; an event with no tool input;
- safety levels null, `"2a"`, `"two"`, 2.5 and true all blocked; level 2 gets the prompt;
- level-2 chained with a red merge is refused, and with a green merge gets the prompt;
- input and safety-level cases on all three copies, and about 100 merge-gate cases on each of the two installed copies (migrator and init) (including every construct and text form above, the pinned head, a lookup that hangs, and the decision record), grouped as: allowed forms (number with `-R`, URL, `github.com/OWNER/REPO`, after `cd` with `2>&1`, `--auto` with a number or URL target, `--disable-auto` without one, merge words inside `echo`, `git merge` beside `gh pr view`); checks (red, failed lookup with and without output, non-JSON, empty state, no checks); repository and selector (none named, `--auto` without a repository, PR or with a branch name, current branch, branch name, URL vs `-R`, two `-R`, other host, two selectors, expansion, `--subject` number); options (`--admin`, `--admin --auto`, unknown option, missing value); environment and host (assignment on the merge, `PATH=`, `export` earlier, assignment-only earlier, guard `GH_HOST`); program identity (path, `$GH`, `command`, `env`, `xargs`, `bash -c`, `eval`, `python3 -c`, backquotes, `gh api .../merge`, a function body, a heredoc line, a newline); an unbalanced quote; and a check that the guard's own lookup is pinned to `github.com` and the named repository with `GH_REPO` dropped;
- an end-to-end case per copy that runs the exact settings hook command (`bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/dangerous-command-guard.sh" "$TOOL_INPUT"`) through `/bin/sh -c` with `TOOL_INPUT` unset and the event on stdin.

The existing guard tests (gh-pr-merge-gate, sql-parity, command-context, database-rules, force-with-lease,
flags-between, literal-credential, pretooluse-parity, codex-dangerous-command-block) must stay green.

## Related work

```related-work-json
{
  "observedAt": "2026-12-08T00:22:29Z",
  "paths": [
    "src/core/PostUpdateMigrator.ts",
    "src/commands/init.ts",
    "src/templates/hooks/dangerous-command-guard.sh"
  ],
  "keywords": [
    "dangerous-command-guard",
    "gh pr merge gate",
    "safe-merge",
    "merge gate",
    "fail open",
    "PreToolUse guard"
  ],
  "semanticScope": "the built-in PreToolUse dangerous-command guard: how it reads the hook event, the safety-level switch, level-2 ordering, and its gh pr merge checks gate",
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects (32) and GET /initiatives (2740) on the agent server, filtered for dangerous-command, guard, merge gate and gap fix (7 Dec 2026)",
      "locator": "evidence:echo-initiatives-20261207",
      "matchCount": 2,
      "matches": [
        {
          "ref": "initiative feedback-417fdaca (must-refuse PreToolUse guards fail open when they crash: installed hooks never set onFailure)",
          "decision": "set-aside",
          "reason": "covers the hook runner's behaviour when the guard process itself crashes or times out; this change makes the guard refuse when it runs but cannot check, which is complementary and does not touch hook settings"
        },
        {
          "ref": "initiative feedback-edf41f09 (dangerous-command guard bypassed by rewording a recursive delete)",
          "decision": "set-aside",
          "reason": "about the destructive-pattern list; this change leaves that list unchanged"
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "ls docs/specs | grep guard, merge-gate, safe-merge; read DESTRUCTIVE-TOOL-TARGET-GUARDS-SPEC.md, GUARD-POSTURE-ENDPOINT-SPEC.md headers; round 8 responsibility search: git grep in src and scripts for shell tokenizers (shlex, shell-quote, parseShell) and tool-event normalizers (tool_input readers)",
      "locator": "repo:docs/specs/DESTRUCTIVE-TOOL-TARGET-GUARDS-SPEC.md",
      "matchCount": 4,
      "matches": [
        {
          "ref": "docs/specs/DESTRUCTIVE-TOOL-TARGET-GUARDS-SPEC.md",
          "decision": "set-aside",
          "reason": "guards destructive manager targets in TypeScript (SourceTreeGuard); not the shell hook"
        },
        {
          "ref": "docs/specs/GUARD-POSTURE-ENDPOINT-SPEC.md",
          "decision": "set-aside",
          "reason": "reports which guards are on; reads posture only and does not change guard decisions"
        },
        {
          "ref": "src/core/sqlCommandContext.ts (SQL_COMMAND_CONTEXT_CHECK, the guard's shared embedded shlex tokenizer)",
          "decision": "reuse",
          "reason": "the merge gate tokenizes with the same shlex settings (posix, punctuation_chars ;&|()<> and newline) so both carve-outs read a command the same way; its function proves SQL literal data and does not split merge arguments, so the gate keeps its own reader; folding both into one shared module is the three-copies refactor recorded under Left behind"
        },
        {
          "ref": "src/monitoring/NativeHookEvents.ts and src/server/hookEventDispatch.ts (server-side tool-event readers)",
          "decision": "set-aside",
          "reason": "they read hook events inside the server for telemetry and dispatch; the guard is a standalone shell hook that must decide without the server, so it cannot call them"
        }
      ],
      "limit": "name and keyword search over docs/specs only; no meaning-based search is available"
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open --search dangerous-command-guard / gh pr merge gate / merge gate / safe-merge on JKHeadley/instar; files read for #4249 and #4309; #4309 file list re-read 2026-12-08T01:05Z via the pulls files API (the earlier read missed its guard-copy edits)",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4249",
          "decision": "extend",
          "reason": "runs the same guard for Antigravity and Gemini by feeding it {tool_name, tool_input:{command}} on stdin, which is the envelope this change validates, so its sessions gain the fail-closed reading; it inserts three lines near init.ts:4699, so whichever lands second rebases that hunk"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4309",
          "decision": "extend",
          "reason": "runs this guard for Pi sessions through engine-pretool-adapter with {tool_name:'bash', tool_input} on stdin, and it ALSO edits both installed guard copies (PostUpdateMigrator.ts +280 -18, init.ts +35 -12) with its own stdin read and node fallback; this change adopts the same read, makes the shell-tool name match case-insensitive so Pi's lower-case bash is strict, and is stricter on a shell event without a command (refused, where #4309 passes it); whichever lands second rebases the envelope hunk and keeps the stricter rule; the owning session (Gemini Support) was told on 2026-12-07"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged --search 'dangerous-command-guard merged:>=2026-11-23', 'gh pr merge', 'safe-merge'; ancestry of each against base d68d1ae1 checked with git merge-base",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4059",
          "decision": "reuse",
          "reason": "removed a stray command from the merge guard templates; in base d68d1ae1, so this change builds on it"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4215",
          "decision": "reuse",
          "reason": "made level-1 blocks final; in base, and level 1 is unchanged here"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3707",
          "decision": "reuse",
          "reason": "SQL literal-data carve-out; in base, and it now also runs for level-2 agents because the early exit is gone"
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /projects on the agent server (32 projects): none owns the guard; this change belongs to Gap Fixes Go Live (Chief of Staff repairs 2ffeb6ed, item 4)",
      "locator": "evidence:echo-projects-20261207",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Decision points touched

- Unreadable or malformed hook event (no stdin, invalid JSON, a non-object event, `tool_input` or a command field that is not text, `command` and `cmd` that differ) is refused with exit 2 — invariant; basis: irreversible-consequence; evidence: a shell command the guard could not read runs the moment the hook allows it, and a destructive one cannot be undone, while a refusal costs one retry with a readable event.
- Safety level: only the exact value 2 relaxes to level 2; anything else is level 1 — invariant; basis: enumerable-domain; evidence: the setting has two defined values (1, 2) in `.instar/config.json` `safety.level`; every other value is undefined, and the undefined case must take the stricter of the two.
- Level-2 ordering: the self-check prompt is emitted after the SQL rules and the merge gate — invariant; basis: enumerable-domain; evidence: the order of three existing checks, no new decision; before this change the prompt ended the run and skipped the later hard blocks.
- `gh pr merge` admission (a plain merge with an established program, arguments, PR, repository, host and environment, on readable all-passing checks; anything else that could be a merge refused) — invariant; basis: irreversible-consequence; evidence: a merge to main reaches every agent with the next release, and a red merge caused the #539/#540 fleet outage (2026-05-27) that this gate was built for; the refusal costs adding -R or using --auto.
- `--admin` refused in every form, and `--auto` with `--disable-auto` refused as conflicting — invariant; basis: irreversible-consequence; evidence: `--admin` bypasses branch protection, the repository's own record of what must hold before a merge, and the guard cannot establish authorship, the exact checked head or approvals (Identity 35f748c5); safe-merge.sh is the dedicated route for an authorized admin merge, and `--auto` keeps the protections.
- Tightened merge rules that are new refusals, not only could-not-check cases: `-R` or a PR URL required, branch-name and current-branch selectors refused, `--admin` refused, a push, update-branch or `source` earlier in a direct merge command refused, a merge-mentioning argument to a non-inert program refused — invariant; basis: irreversible-consequence; evidence: each closes a way a checked-looking merge lands a different PR, repository or head than the one checked (the folder can differ from the hook's folder; a push changes the head; `--admin` skips protection), and a merge to main reaches every agent with the next release; each refusal names the one-line remedy, and `--auto` remains for every case.
- Lookup deadline of 4 seconds for all gh reads in one command — invariant; basis: external-constraint; evidence: Codex installs this hook with a 5-second timeout (`src/core/installCodexHooks.ts:109`), and a killed hook lets the command run, so the guard must decide before that; 4 leaves a second for the rest of the script.
- Decision record per merge-gate decision — invariant; basis: enumerable-domain; evidence: two events (merge-refused, merge-admitted), metadata only; it is evidence for graduation and never read by the guard.

> fixed-limits: one, the 4-second lookup deadline (row above, basis external-constraint: the 5-second Codex hook timeout set by `src/core/installCodexHooks.ts`; legitimate counterexample it rejects: a gh read slower than 4 s on Claude, whose limit is longer; accepted because a normal read takes under a second and the remedy is a retry or `--auto`). The 7-day graduation window is a review horizon, not a decision limit. The lists in the merge parser (gh's value and boolean flags, the inert programs echo/printf/grep/rg, the wrapper names used for messages) are enumerable-domain sets taken from gh's own flag list and the shell; an unknown flag or program is refused, so a list that is incomplete fails closed, never open.

## Frontloaded Decisions

1. A shell command the guard cannot read is refused, never allowed; other tools' events pass whatever their shape, except a `tool_input` carrying different `command` and `cmd` text, which is refused for every event (Change §1). When the merge parser cannot run (no python3), a command whose text holds gh and merge is refused and any other command passes the merge gate. When python3 cannot run, node reads the event; only if neither runs is the command refused, saying so.
2. A merge must name its repository (-R or a PR URL). The folder is never used to infer it, because the shell's folder can differ from the hook's.
3. Only a PR number or a github.com PR URL selects a PR. Branch names and the current-branch form are refused.
4. `--admin` is refused in every form (Identity 35f748c5). safe-merge.sh and `--auto` remain.
5. `--auto` needs the same explicit target and is left to GitHub's required checks; `--disable-auto` alone needs none; both together are refused.
6. A PR with no checks at all needs `--auto`.
7. Commit and tag messages and the arguments of gh subcommands that cannot merge are data and pass. Other text holding gh and merge given to a program other than echo/printf/grep/rg is refused; the message says to rephrase or use a file.
9. A pinned merge (`--match-head-commit`) is checked against that head, read before and after the checks.
10. A push earlier in the same command as a merge is refused; push and merge in separate commands.
11. github.com only; GitHub Enterprise is out of scope.
12. One 4-second deadline for all lookups, under Codex's 5-second hook timeout; a lookup that does not answer is refused.
8. The reference template copy gets the input change and the safety-level rule; it has no merge gate and nothing installs it. Acceptance covers input and safety level on all three copies, and the merge gate on the two installed copies.
13. Accepted limits, each decided rather than open: the checks read carry no commit SHA, so a pinned merge is tied to its head by reading the head before and after; a residual race remains (the head moves to another commit and back between the two reads, and the lookup in between reports the other commit's checks), which needs two force-pushes within seconds and is accepted as deliberate evasion, not closed; a merge-mentioning argument to an unlisted program is refused, because the guard cannot know that program does not run it, and the message names the remedy; a hook that dies before returning is the engine's decision, which the separate runner-failure work owns (initiative feedback-417fdaca); for other adapters (#4309 Pi, #4249 Antigravity/Gemini) the input rule depends only on the tool name: a shell tool name in the strict list must carry a readable command, and any other name passes. An adapter whose shell tool has a name outside the list would pass unread; the list, matched in any letter case, covers every shell tool name the engines send today (Claude `Bash`, Codex `exec_command`/`shell`/`local_shell`, Gemini `run_shell_command`, Pi `bash`), and a new adapter adds its name as part of its own wiring. #4309 also edits the same stdin read in both installed copies; whichever lands second rebases that hunk and keeps the stricter rule here (a shell event without a command is refused). The parser tokenizes with shlex, which drops quotes, so a quoted argument that is only shell operators (`';'`, `"&&"`) cannot be told apart from a real separator: in a command that mentions gh and merge it is refused outright (round 10 showed `gh pr merge N -R o/r ';' --admin` would otherwise be read as a merge followed by a separate command, leaving `--admin` unchecked). A quoted value that merely contains an operator (`'fix; then x'`) is read correctly with its pin (probed in round 8).

## Open questions

*(none)*

## Multi-machine posture

- **Guard logic: unified.** Every machine runs identical code from the same release, written by the PostUpdateMigrator on update. It holds no state, so there is nothing to replicate; it reads only the command text, that machine's `safety.level`, and GitHub (the same answer from every machine). No notices, no generated URLs.
- **Decision record: proxied-on-read.** `.instar/logs/dangerous-command-guard.jsonl` is written where the command ran. The graduation check reads it in each pool machine's agent home and adds the counts; no new route is needed, and nothing reads it at decision time.

## Maturation plan

- **ladder:** not applicable: no flag, corrects the always-on built-in guard
- **test-agent-live:** the guard's input and merge cases run against the installed hook command on a throwaway agent home (the end-to-end vitest case copies each rendered copy into a temporary project and runs the exact settings hook command through /bin/sh -c with TOOL_INPUT unset and the event on stdin); the Mini screen on the exact tree runs the full selection.
- **dev-agent-live:** live on Echo and other development agents with the release that carries it; the migrator rewrites the hook on update. Check after install: the installed guard refuses non-JSON stdin and a merge without -R, and allows `ls`.
- **fleet:** normal release; there is no switch to hold, because this corrects a guard every agent already runs.
- **graduation criterion:** within 7 days of release, the decision records across development agents' machines show at least 5 `merge-admitted` rows, and every `merge-refused` row, matched to its session transcript, was a correct refusal (the row carries only time and outcome, so a refusal that cannot be matched to exactly one transcript counts as unverified and holds graduation); a wrong refusal is fixed in the guard, never by loosening a correct one. Zero merges in the window means not yet graduated, not passed.
- **dark-window:** none; a correction to an always-on guard ships live (User-Facing Fixes Ship Live).

## Rollback

A hot-fix release that reverts the three copies. No data or state migration: the migrator rewrites the hook on every
update, so a revert reaches agents the same way.
