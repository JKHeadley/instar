# Convergence Report — Pre-tool guards for Antigravity and Gemini CLI sessions

**Spec:** [docs/specs/engine-guard-hooks-agy-gemini.md](../engine-guard-hooks-agy-gemini.md)
**Slug:** `engine-guard-hooks-agy-gemini`
**Converged at:** round 9, under the skill's round-cap rule, by Echo's decision (2026-12-04 12:45 PT). Round 9's one design finding, a rollback availability risk, is fixed in the text and accepted without another round.
**Iterations:** 11 (rounds 10 and 11 on 21 December 2026, after the live run and the simplification; see the last section)
**Final-round design findings:** 1 in round 9 (adversarial; codex marked 3 as design, of which 2 repeat items settled by scope in rounds 7-8 and 1 is a wording contradiction; see Convergence Verdict)

related-work-review-sha256: 69d3f23e59dae0b7746005ba2ae256a6dad2867e97957aaecde0ec2784b0c625

## Cross-model review: codex-cli:gpt-6.3-astra

Rounds 10 and 11 ran on gpt-6.3-astra; rounds 1 to 9, described next, ran on gpt-6.2-astra.

A real GPT-tier pass ran through the agent's codex CLI in all nine rounds, from a neutral working folder, with no spawn-cap override. Every round returned `ok`, verdict SERIOUS ISSUES. In round 4 the first call was made with the wrong family id (`codex` instead of `codex-cli`) and was refused as `untrusted-framework` before anything was sent. It was re-run correctly in the same round and returned `ok`. gemini-cli was not available (`gemini-not-authed`), and grok was not enabled.

## ELI10 Overview

Instar agents can run their work on several AI engines. Two of them, Antigravity ("agy") and Gemini CLI, run with every approval prompt switched off. On Claude and Codex two automatic checks run before every tool call:
- a check that refuses clearly destructive shell commands;
- a check that asks the agent's own server whether an outside action may run.

On agy and Gemini neither check runs. This spec adds one small translator so both engines run the same two checks, unchanged, on by default, and it refuses the call whenever it cannot get an answer.

The hard part is not the translator. It is making sure each engine actually loads the check and cannot quietly lose it:
- Gemini only runs settings hooks in a trusted folder.
- Gemini ignores a system settings file that root does not own.
- Gemini rewrites `$NAME` text inside settings and loads `.env` files into its environment.
- Gemini lets a running session switch a hook off in memory.
- agy runs other hooks beside Instar's.

Most of the review rounds were spent finding and closing these engine-specific ways for the check to silently not run.

The trade-off is strictness:
- After the scope decision, the checks get exactly the posture they have on Claude and Codex.
- A Gemini launch whose own settings would stop the check from running is refused rather than overridden.
- Protection beyond that posture, such as tamper watching or ending sessions whose check was switched off, is tracked separately for every engine at once.

## Original vs Converged

- **Gemini delivery, redesigned three times.**
  - **Original:** Instar wrote the hook into the agent's project settings.
  - **Round 3:** a per-launch "system" settings file. Review proved this cannot work, because Gemini skips a system file that root does not own.
  - **Now:** the project settings file in the agent's own folder again, with:
    - the launch marking that folder trusted, since otherwise no settings hook runs at all;
    - no paths in the file, with the paths passed in environment variables whose `GEMINI_CLI_` names Gemini never strips;
    - a command line Gemini's `$NAME` rewriting cannot turn into shell code.
  - **Why:** every earlier version had a way to load nothing while the launch check reported success.
- **Hooks the person switched off stay off.**
  - **Originally:** turning hooks on for Instar would also wake the person's own dormant hooks.
  - **Now:** Instar adds every other hook to the disabled list, so only its own check runs.
  - **Why:** waking them would widen what runs without the owner's yes.
- **Each check runs only for its own kind of call, as on Claude.**
  - **Originally:** both checks ran on every call, and an unknown tool was blocked if its name contained "mcp".
  - **Now:** shell calls go to the command check and outside-tool calls to the server check. The server identity must survive the server check's own name parsing exactly, and the name alone never decides anything.
- **"Needs approval" is a deny.**
  - **Originally:** it passed as a hint shown in a terminal nobody watches.
  - **Now:** it is a deny that tells the agent how to proceed: get approval and use a Claude or Codex session. When this was written (2026-12-04) the server check had no recorded-approval path. It has one on 2026-12-21: the person approves that exact call once and the next call runs (`POST /operations/evaluate`, verdict `proceed-once`). No work is left open here.
- **The checks cannot be quietly switched off mid-session.** A 10-minute re-check now:
  - compares the hook files and the translator and guard files with shipped content;
  - keys on file change times, which a session cannot undo;
  - ends and respawns, paced, any session whose check may have been switched off in memory.
- **agy file and rollback.**
  - The agy hook file names no agent, so agents that share an account home no longer overwrite each other.
  - It uses a stable node path.
  - It releases the quota reservation when it refuses.
  - Rollback now covers follow-me homes, every folder Instar changed, and the exact prior settings values.

## Experience fit

- **User goal (source: Echo's task brief and the owner's 2026-12-01 parity rule):** Antigravity and Gemini sessions get the same two guards as Claude and Codex, default-on, with no staged rollout.
- **Ordinary journey:** nothing visible changes. The guard is installed and checked at each launch, and the person is never asked to edit a file or tap anything.
- **Contrasting cases:**
  - **Operator settings that stop the check** (hooks off, the check disabled, an explicit choice not to trust). Gemini is refused on that machine, with one plain-words message and a blocker record. Instar does not change the setting.
  - **A conversation pinned to an engine whose check cannot be installed.** It is refused in plain words, and the pin is never silently changed.
  - **An unpinned conversation.** It is refused in the same way; moving it to another engine is outside this change.
- **Evidence limits:** the engine facts come from the installed Gemini 0.72.0 bundle and the agy 1.5.21 binary strings. Facts marked UNVERIFIED are settled by the throwaway-agent live proof, which has a decided result for each outcome.
- **Unresolved experience risks:**
  - A machine whose operator turned Gemini hooks off, or chose not to trust the folder, cannot run Gemini sessions there until that setting changes. Instar does not change it.
  - Advice from the checks reaches only the terminal on Gemini, which is a known parity gap.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| 1 | codex, security, scalability, adversarial, integration, decision-completeness, lessons | 38 | 17 | 2.1–2.8, 3, 4, 5, decision table, fixed limits |
| 2 | codex, security, adversarial, scalability, integration, decision-completeness, lessons | 20 | 25 | 2.3–2.4 (Gemini moved to a per-launch system file), 2.8, 5 |
| 3 | codex, security, scalability, adversarial, integration, decision-completeness, lessons | 17 | 26 | 2.1 (class dispatch), 2.3–2.4 (system file dropped, project file plus trust), 2.8, 3 |
| 4 | codex, security, scalability, adversarial, integration, decision-completeness, lessons | 24 | 26 | 2.1, 2.3–2.4 (GEMINI_CLI_ variables, twins, disabled-list handling), 2.8, 3, 5 |
| 5 | codex, security, scalability, adversarial, integration, decision-completeness, lessons | 15 | 18 | 2.1 (approval deny), 2.3–2.4 (transactions, .env clearing, folder limit), 2.8 (disable detection, content check) |
| 6 | codex, security, scalability, adversarial, integration, decision-completeness, lessons | 15 | 16 | post-cap edits, then superseded by the scope trim |
| 9 | adversarial | 1 | 31 | 5 (N+2 keeps the stub adapter); 2.1 (unknown-tool server field is agy-only; raw opening only on a complete capture); 2.4 (missing adapter or node refuses); 2.6 (adapter written atomically) |
| 8 | codex, security, adversarial, integration, decision-completeness, lessons | 8 distinct | 29 | 2.1 (token lookup folder and empty-token rule, raw self-verification opening, module format), 2.3 (node rule, resume on redirect, project disabled list honoured), 2.4 (two-stage placement), 2.7 (parity rule not extended), 5 (follow-me homes kept), 6 |
| 7 | codex, security, scalability, adversarial, integration, decision-completeness, lessons | 18 (15 distinct) | 56 | scope trim (487 → about 300 lines); after review: gate answers mapped as on Claude, trust respects explicit distrust, unknown tools allowed and signalled, settings-change card removed, auth resolution, log reader timer and dedup, per-machine state files, change class, agy missing-adapter case, Gemini discovered and browser-agent tools |

Standards-Conformance Gate, by round:
- Round 1. Standards-Conformance Gate: ran (9 flags)
- Round 2. Standards-Conformance Gate: ran (9 flags)
- Round 3. Standards-Conformance Gate: ran (7 flags)
- Round 4. Standards-Conformance Gate: ran (10 flags)
- Round 5. Standards-Conformance Gate: ran (8 flags)
- Round 6. Standards-Conformance Gate: ran (11 flags)
- Round 7. Standards-Conformance Gate: ran (8 flags)
- Round 8. Standards-Conformance Gate: ran (9 flags)
- Round 9. Standards-Conformance Gate: ran (8 flags)
- Round 10. Standards-Conformance Gate: unavailable: the reply came back empty
- Round 11. Standards-Conformance Gate: ran (14 flags); its separate fit judgment was not checked (model call failed)

On the post-cap text the gate ran once more, for information only and not as a round, and raised 7 flags.

Cross-model status by round: 1 ok, 2 ok, 3 ok, 4 ok (after one refused call with a wrong family id), 5 ok, 6 ok, 7 ok, 8 ok, 9 ok (round 9 body hash 348e3e24; codex-cli:gpt-6.2-astra, verdict SERIOUS ISSUES, run from a neutral folder with the scope test passed as context, no spawn-cap override; body hash d8a0c9bd).

Round 7 internal reviewers ran as Claude subagents on the authoring session's model (claude-opus-5-5). They were given the scope test verbatim, and told that findings about protection beyond the Claude and Codex posture are precision notes.

Round 8 internal reviewers ran as Claude subagents on claude-opus-5-5, with the same scope test and the instruction that a design finding must name a concrete way the guards fail to install, load or run, or a regression.

Round 9 ran the same way, on spec bb393ee1, with internal reviewers on claude-opus-5-5.

Decision-completeness counts, final round (9): 9 frontloaded decisions, 5 cheap-to-change tags, 5 contested-then-cleared, 0 rejected.

## Full Findings Catalog

Design findings by round, at class level. Precision findings are in Left behind.

**Round 1 (38 design).** Findings fell into these groups:
- input mapping per engine;
- fail-closed handling of adapter errors;
- timeout budgets against the engine's timeout;
- agy file shape and named-hook format;
- Gemini file location and trust;
- migration path for existing agents;
- multi-machine posture;
- rollback that runs no cleanup on revert;
- the canary;
- the signal-only log;
- decision rows without a basis.

All were resolved in the round-2 text.

**Round 2 (20 design).**
- The agy repair placed inside the read-only admission check could not work there. It moved to the spawn path, which writes and verifies.
- The Gemini installer was only reached from init, so the Gemini file was rendered at launch instead.
- Gemini MCP identity comes only from `mcp_context`.
- The engine-version canary was modelled on the Codex canary.
- A two-step rollback was added.

**Round 3 (17 design).**
- A system file not owned by root is skipped by Gemini, so the system-file route was dropped.
- Settings hooks run only in trusted folders, so the launch now sets the trust variable.
- Forcing hooks on would wake dormant operator hooks.
- Dispatch now goes by class.
- The MCP name round trip was checked.
- The "contains mcp" block was removed.
- Delegation must stop the child before it runs.
- A named interval timer was added, guard process groups are killed at the deadline, and log reading is bounded.
- Signals are per machine, and this is stated honestly.

**Round 4 (24 design).**
- Gemini's environment redaction could strip the launch variables, so they use the `GEMINI_CLI_` prefix.
- A failure to start Node is a block on Gemini, through exit 2.
- A hook's own `env` overrides the launch environment, so matching is exact.
- A twin hook in the user layer would replace Instar's, so twins are removed.
- Planted project content persists, and this is recorded as an exposure.
- Unknown tools are blocked on unproven versions.
- The installer could write before refusing, so the result is computed first.
- The rollback could lose the operator's prior settings, so they are recorded.
- The approval-required verdict was downgraded to a hint, so it became a deny.
- Some refusals had no repair, so Instar repairs its own name and twins.
- The log reader could drop data or overlap with itself, so it carries data over and runs one reader at a time.
- The interval lock could block the server, so it makes one non-blocking attempt.
- Follow-me homes are cleaned in rollback.
- A quota reservation could leak on refusal, so it is released.
- A node path could go stale, so a stable path is used.
- The Gemini file could be swept into commits, so it goes in `info/exclude`.

**Round 5 (15 design).**
- The approval-required verdict is a deny on both engines.
- Hooks-off intent was lost after the first launch, so each launch first removes Instar's own earlier changes from its view.
- A refusal could leave a partial write, so the write step can recover.
- An agy plugin hook could override Instar's verdict, and this now has a decided outcome.
- The proven-version table lives in the shipped adapter code.
- A log-reader backlog is drained in chunks.
- An unpinned refusal is retried on the next candidate.
- A planted `.env` could set shell or Node startup variables, so those are explicitly cleared.
- The adapter and guard files themselves were unchecked, so they are compared with shipped content.
- A launch folder outside the agent's own folders is restricted.
- The `/hooks` disable command acts in memory, so the session is ended and respawned.
- Gemini's `$NAME` expansion is applied before matching.

**Round 6 (15 design, all addressed only in the post-cap text):**
- The agy workspace hook precedence is unverified. It now has a live-proof outcome.
- Gemini command text could become shell source after expansion. Variables are now read with `printenv`.
- The in-memory write journal was lost on a crash. A journal is now kept on disk and replayed.
- File-content detection can be undone by putting the file back. Detection now keys on file change times.
- The respawn burst is now paced 60 s apart, and the job outcome is stated.
- Concurrent Gemini launches could refuse each other falsely. Launch checks are now serialized.
- Rollback N+1 would block every Gemini tool. It now keeps the node variable.
- Two live-proof facts had no decided outcome. Both now do.
- The disable-detection scope was undecided. It now covers every session of that engine on the file.
- The folder-outside refusal went to the wrong path. The session now launches in the agent home instead.
- The single placement retry could leave a conversation unanswered. All refused candidates are now excluded until none is left.
- Matching used the wrong environment. Gemini's own `.env` selection is now reproduced before matching.
- The Gemini node variable was never set. It is now the fourth launch variable.
- Guard-file restores flip-flopped during rolling updates. Content matching any shipped release is now treated as version skew.

**Round 7 (18 design, 15 distinct, on the trimmed text):**
- **How the adapter reads the gate's three "approve with advice" answers.** Codex, security and adversarial all raised this. The adapter now reads a fixed list of opening lines; anything else is a deny. A test runs the shipped guard text.
- **Approval-required became a deny, which was stricter than Claude.** The spec also wrongly said the gate has no recorded-approval path. Lessons-aware raised this. The gate's answers now map as on Claude. Approval that must come first goes through the gate's existing ask path: deny, then proceed once the person approves.
- **Forced trust overrode an operator's explicit choice not to trust.** Lessons-aware raised this. That choice is now a refusal, as with Codex's trust seeder.
- **The settings-change card contradicted the out-of-scope list.** Decision-completeness and codex raised this. The card is removed, and the refusal stands.
- **Unproven-version blocks had no owner and went beyond Claude posture.** Decision-completeness raised this. Unknown tools are now allowed and signalled; the version canary signals only.
- **The gate's auth fallback fails on paired agents under Gemini redaction.** Security raised this. The adapter now resolves the token as agent scripts do.
- **The degradation reporter does not deduplicate.** Scalability raised this. The reader now deduplicates.
- **The log timer was tied to the agy-only refresher.** Scalability raised this. The reader now has its own timer.
- **The agy hook broke when an agent had no adapter file.** Integration raised this. The command now allows on a missing file, and the spawn refuses.
- **The rollback record was undeclared state that git sync syncs.** Integration raised this. There is now one file per machine.
- **No change class was declared.** Integration raised this. The class is now capability, with ladder not applicable.
- **Gemini discovered tools bypassed both guards.** Adversarial raised this. They now go to the gate.
- **The `mcp_context` precedence and browser-subagent outcome were unstated.** Adversarial raised this. Precedence is now stated, and browser-subagent tools are blocked.

**Round 8 (8 distinct design, on the round-7 text). Fixed in the text, not re-reviewed:**
- **The token lookup depended on the working folder.** Security raised this; scalability noted it. A Gemini hook runs in the launch folder, which may be a worktree, and `secret-get.mjs` finds `.instar` from its working folder, so every outside-tool call there would be denied. The adapter now runs it by absolute path from the agent's project folder. It looks a token up only when the variable is unset, never when it is set but empty, as on Claude.
- **Self-verification advice became a deny.** Lessons-aware raised this; security noted it. At safety level 2 the command guard builds its answer with `echo` and no escaping, so it is often not valid JSON, and the adapter would deny where Claude runs the command. The adapter now recognises the raw opening before parsing.
- **Module format.** Integration raised this. The adapter would fail to load under a `"type": "module"` package, and Echo's own home has one. It now uses dynamic `import()` only, as the gate does, with a test.
- **The parity rule extension would write Codex files.** Integration raised this. `hookParityRule` renders Claude, else Codex. It is no longer extended, and the item is moved to section 6.
- **The node path rule could refuse every spawn on an nvm-only machine.** Decision-completeness raised this; integration noted it. The rule is now `selectDurableNode`, with a versioned fallback.
- **A resumed session moved out of a separate clone would resume the wrong chat.** Adversarial raised this; integration noted it. The session now starts fresh with the continuation context.
- **Rollback deleted the shared follow-me hooks file.** Codex raised this. A peer agent still on release N could lose its guard. N+1 now leaves follow-me homes alone, and the command allows once this agent's adapter is gone.
- **The project file's disabled entry was silently dropped.** Codex raised this. That is an override of someone's choice, which is beyond Codex posture. It is now honoured, and the launch is refused.

**Round 9 (1 design, on spec bb393ee1).** Security, scalability, integration, decision-completeness and lessons-aware found no design issue. All eight round-8 fixes were confirmed against the source.
- **Release N+2 deleted the stub adapter while older Gemini sessions still name it.** Adversarial raised this. Their hook would then block every tool call until the session is respawned, so the old claim that "a hook left anywhere exits 0" was false. N+2 now keeps the stub, and it is deleted only once those sessions are gone. Fixed in the text, not re-reviewed.

Round 9, codex findings it marked design:
- Folder trust: a repeat of the round-7 scope settlement, Codex parity.
- A planted `.env` that switches the hook on for a hand-started run: the planted-settings class, out of scope since round 7.
- Unknown Gemini tools with a server-shaped field: a real contradiction in the wording, resolved in the text. The server-field rule is agy-only, and on Gemini only the command guard runs.

Round 9 precision, one line each (not iterated):
- The token lookup needs its own budget, process group and capture caps, counted inside the deadline.
- The node path:
  - choose it once at boot, asynchronously, without the native-module filter, and check only that it is executable at spawn;
  - quote it in the agy command;
  - require Node 18 or later.
- The 10 s command-guard budget: write the derivation and state that it differs from Claude.
- The 2 KB reason cut keeps the head, while the guard's instruction is at the end.
- The server-field block for an unknown agy tool goes beyond Claude posture. Consider allowing and signalling it.
- Gemini hooks-off refusal: phrase it as one yes/no decision, never as a file edit.
- Add an "Instar's allow against another agy hook's deny or ask" case to the live proof.
- Name the Gemini login used for the live proof before the run starts.
- Run the opening-recognition test against the init copy of the guard too.
- Add the sign-in pane to the list of runs without `INSTAR_*` variables.
- `antigravityWiring.ts` lives in `src/commands/`.
- Fix the wording on the config fallback for runs launched without credentials.

Precision-by-scope, round 8:
- Codex repeated that trusting the folder widens approval mode. This was settled in round 7: Codex seeds trust for any launch folder (`ensureCodexProjectTrusted.ts`, `SessionManager.ts:10198`).

Precision-by-scope (listed, not iterated):
- Codex's point that trusting the folder widens approval mode. This is Codex parity, and an explicit distrust now refuses.
- A planted `.env` activating the hook for hand-started runs. This is the planted-settings class, out of scope.
- In-session disable and tamper notes from several reviewers.

## Proportion

This is a Tier 2 change: security-sensitive, across two engines. The spec had about 487 lines before the scope trim and about 306 after (roughly 20 of them related-work JSON). It used 6 of 6 rounds plus one authorized extra round. The design count fell from 38 to 15 but did not reach zero. Each round the engines revealed another way for a hook to silently not load. That is the nature of this change, not wording churn.

## Left behind

Precision findings not iterated on, one line each, by class:
- Related-work coverage is partial: title filters and capped merged lists. Check PR bodies and diffs for settings-transaction and session-invalidation overlap before building.
- All section 6 out-of-scope items share one tracking reference, CMT-2710, with no separate item for each. CMT-2710 was closed on 2026-12-05; since 2026-12-21 the items still open are carried together by CMT-5649, due 2026-12-28, which asks for an owner or a reasoned no for each.
- The 2 KB deny-reason cut and the stderr trace on a failed log append need derivation and live confirmation.
- Advisory guidance on Gemini reaches only the terminal. This is a known parity gap, tracked.
- Signals are per machine. A pool-wide degradation read is tracked.
- The cost of trusted-hooks entries Gemini writes per worktree is recorded but not pruned.
- Several citations were corrected in later rounds. Re-check line numbers at implementation time, since the checkout HEAD is 41df458a.

Round 8 precision, one line each:
- Tool names containing `__` are blocked by the round trip, while Claude runs them through the gate's lossy split. This is rare. Compare after the gate's own normalisation, or state the difference.
- `INSTAR_SESSION_NAME` is removed under Gemini strict scrubbing (`GITHUB_SHA` set) or a blocked-variables entry, and the gate then skips its hold on revived sessions. Carry `GEMINI_CLI_INSTAR_SESSION_NAME` and restore it.
- Under the same strict scrubbing `INSTAR_AUTH_TOKEN` is removed too. The token lookup covers it.
- Nothing sets `INSTAR_ENGINE_VERSION` on agy yet. Add it beside `INSTAR_AGENT_HOME`.
- The reason given for Gemini guidance delivery is wrong. An AfterTool hook's `additionalContext` reaches the agent, which is a cheaper way to deliver it. It proposes no work for Antigravity; delivering guidance on Gemini is one of the section 6 items carried by CMT-5649.
- The command guard's 10 s budget is derivable: 30 − 5 − 3 − 12. Write the derivation.
- The reader state file causes git-sync churn. The adapter log has no cap while the server is down. Lines can be lost at rotation. The tmux environment read must be async.
- Command text should contain no `$` followed by a word character or `{`. The current rule only says no `$NAME`.
- The adapter is written only at release migration. The spawn path could write it when it is missing.
- When the work home and the review home are the same folder, the writer should skip. Wizard runs without `INSTAR_*` variables depend on the provisional home having no hooks file.
- An operator's own hooks-off setting leaves Gemini refused, and the only fix is a file edit. There is no phone path (Q5, B3).
- Constitution gate flags were engaged by the lenses above:
  - the server-field block;
  - the opening-text match;
  - the 64 KB cap and the 2 KB cut;
  - guidance on the terminal only;
  - trust;
  - removal of a foreign agy hook;
  - the clone redirect;
  - re-deriving Gemini's settings.

Accepted design findings at the cap: none. The round-6 design findings concern safety and security, so per the skill they go to the approver, not to Left behind.

## Scope decision after the cap (Echo, 2026-12-04 12:12 PT)

After round 6 did not converge, Echo (the spec's author and approver; the change touches no constitution or CODEOWNERS path) set this scope test for every mechanism:

> This change gives Antigravity (agy, sessions + jobs) and Gemini CLI interactive sessions the SAME two pre-tool guards Claude Code and Codex sessions have, with the SAME protection posture those engines have today. A mechanism stays in scope only if it is needed for the guards to be installed, load and run on these two engines. Anything that protects the guards more than Claude and Codex protect theirs today is OUT of scope.

Checked against the checkout's source before cutting (`src/` at 41df458a):
- Claude and Codex guard scripts are rewritten only by the update path (`PostUpdateMigrator.migrateHooks`); nothing compares or restores them between updates. `TemplatesDriftVerifier` covers relay scripts only and never restores.
- Codex project hooks are not re-registered during update (`PostUpdateMigrator.ts`, "project registration skipped during update"). `codexHookArm.ts` (F3) leaves a hook the user disabled exactly as the user set it and only reports it. The Codex canary reports trust drift and does not repair it.
- Neither engine has a periodic re-check that ends or respawns sessions, any detection of an in-session hooks disable, or a write journal.
- Codex does take a hook-trust step at launch (`--dangerously-bypass-hook-trust`) and seeds project trust. So the Gemini trust step stays in scope as its counterpart.

Moved to section 6 of the spec, as one bullet with this reason: "goes beyond the posture Claude and Codex have; if wanted it belongs to every engine at once":
- tamper detection and restoring of the adapter, guard and hook files;
- in-session `/hooks` disable detection;
- the 10-minute re-check that repaired files and ended or respawned sessions;
- the on-disk write journal and the three-file transaction;
- restoring guard files during rolling updates;
- clearing interpreter startup variables a planted `.env` could set;
- overriding an operator's hooks-off setting, which meant disabling every other hook, and removing `instar-guards` or twins from user-level files;
- transcript-based confirmation that the guards fired.

Also cut as no longer needed:
- Re-placing an unpinned spawn after a hooks refusal. This is an availability item, shared with the existing not-signed-in refusal, and now a separate tracked bullet.
- Serialized launch checks. Instar now writes one file with identical content, so concurrent launches cannot conflict.

Kept, as needed for the guards to install, load and run:
- the fail-closed adapter;
- the install, update and migration paths;
- the agy drift gate, extended to the hooks file on its existing rule for entries Instar did not write;
- the Gemini launch presence and folder-trust check, including Gemini's variable expansion, `.env` loading, redaction and root-ownership rules that decide whether the hook loads;
- metadata-only logging, which keeps the 10-minute interval for reading the log only;
- the engine-version canary, rollback and the live proof.

The Gemini launch check now refuses, instead of overriding, settings that would stop the hook. Since round 7 there is no settings-change card; the refusal names the machine, file and setting.

Echo authorized one extra review round (round 7) on the trimmed text. The spec went from 487 to about 300 lines.

## Convergence Verdict

**Converged at round 9, under the round-cap rule. Tag written with 9 iterations.**

**Echo's decision (author and approver, 2026-12-04 12:45 PT).** Accept the round-9 rollback fix under the skill's round-cap rule and tag with 9 iterations. Basis:
- Echo read section 5 of spec 84fbe3ff. Keeping the stub adapter through release N+2 and deleting it only once the sessions launched before N+2 are gone is correct.
- The risk is availability during a rollback, not safety, security or data loss. At the cap, the skill lets such a design finding be accepted rather than sent to the operator.
- The fix only removes a deletion. It adds no mechanism that would need review.

**Codex's two repeat points, settled scope notes (not design findings):**
- **Trusting the Gemini launch folder** widens approval mode and loads project content. Settled in rounds 7 and 8 as Codex parity: Codex seeds trust for any launch folder (`ensureCodexProjectTrusted.ts`, `SessionManager.ts:10198`), and an explicit operator distrust refuses the launch.
- **A planted `.env`** that sets the adapter variable for a hand-started or headless Gemini run. This is the planted-settings class, out of scope since round 7 (section 6: protection beyond Claude and Codex posture).

The text that follows was written before Echo's decision and is kept as the round-9 record.

**Round 9 left the spec untagged pending Echo's decision.**

Round 9 confirmed all eight round-8 fixes. Five of the six internal lenses found no design issue. The single design finding is a false rollback claim, which the skill counts as design-class rather than precision: release N+2 deleted a file that running Gemini sessions still name. That would make those sessions fail closed, blocking every tool call, until they are respawned. It is an availability risk during a rollback, not a safety, security or data-loss risk, and it is fixed in one paragraph of section 5, a step this PR does not build. Under the rule set for this round (any in-scope design finding means no tag), the spec is left untagged for Echo to decide.

The Tier 2 commit-gate pre-checks pass on the current text:
- `parent-principle` matches the exact heading at `docs/STANDARDS-REGISTRY.md:487`.
- The commit gate's own scan for untracked open work found none in the spec text on 2026-12-04, and none again on 2026-12-21. It had not been run on this report, where a scan on 2026-12-21 found five mentions on four lines; they are reworded above and here.
- The report contains no literal tracked marker.

Round 8 history follows.

**Not converged after round 8.**

Round 8 confirmed the round-7 fixes, and scalability found no design issue. Eight distinct in-scope design findings remain. None asks for protection beyond Claude and Codex. They fall into two kinds:
- Ways the guards would fail to load or run on these engines: the token lookup folder, the module format, the node path, and the parity-rule extension.
- Regressions or overrides: the level-2 advice deny, the resume on redirect, the shared follow-me file, and the project disabled entry.

All eight are fixed in the text but not reviewed. The new edits are local, mostly single sentences in sections 2.1, 2.3, 2.4, 2.7, 5 and 6.

Round 7 history follows.

The scope trim worked as intended. No round-7 design finding asked for more protection of the guards, and those notes were all precision-by-scope. Round 7 still found 15 distinct in-scope design findings. Most of them were about the adapter's mapping and about parity with Claude and Codex, not about hooks silently failing to load. All of them are fixed in the current text, but the fixes have not been reviewed by another round.

What remains UNVERIFIED in the spec, settled by the throwaway-agent live proof, which has a decided outcome for each case:
- agy's tool list, MCP step shape and `send_command_input` text field. This is a merge condition.
- agy's handling of a broken hook, including a node exit 1.
- Whether agy shows `reason` on an allow.
- How agy combines several pre-tool hooks: plugin and workspace hooks.
- Whether hooks fire inside subagents on both engines.
- Live confirmation that `mcp_context` is present on a real Gemini MCP call.
- Whether the first-seen project-hook warning stalls a Gemini session.

Recommendation: the approver decides whether to run an eighth round on the fixed text. Do not set `approved: true`.

## Post-convergence mechanical edit

After tagging, Echo added the frozen carrier excerpt for CMT-2710 at the end of section 6, with its generated ledger at docs/specs/carriers/engine-guard-hooks-agy-gemini.json. The commit gate requires both for the spec's tracked markers. No design text changed. The related-work digest above was refreshed for that edit, the convergence tag was re-written with the same values, and the approval was re-applied.

## Post-convergence mechanical edit 2 (Echo, 2026-12-04 14:05 PT)

The repository's pre-push rule test `feature-ladders-coverage` requires a spec with no ladder to give its reason in the form `not applicable: <reason>`. The maturation plan's ladder line read only "not applicable.", so Echo gave it a short form of the reason the spec already states for the change class (the owner's 2026-12-01 no-phasing rule and section 5's rollback), within the 160-character field limit of the maturation-plan gate. No design text changed; the digest above is that of the edited body. In the same follow-on commit, the adapter's eight fail-closed catch blocks were tagged for the silent-fallback rule test, and the exit backstop now exits non-zero when it cannot write its deny, so Gemini's hook wrapper blocks the call (a reviewer found that catch only swallowed the error). A fresh reviewer checked the follow-on as a delta.

## Rounds 10 and 11 (21 December 2026)

**Why the text was opened again.** The live run on Antigravity 1.5.21 settled the engine facts. Two changes to the shared guards altered what the adapter reads. The pull request was split, Antigravity first. Then the owner asked that the checks follow the constitution, not be over-engineered, and not hobble the agent.

**Round 10** (one separate non-author reader; codex, verdict SERIOUS ISSUES). Wording and record findings: the merge condition named both engines although they ship apart, two statements about timeouts were out of date, and related work was missing. All are fixed in the text.

**The simplification.** Every check was read against *Occam's Razor: Simplest Robust Route* and *Security Must Leave a Way Forward*. Section 1 of the spec lists what was removed and what was kept although stricter than Claude, each with its harm. The change became about 1,000 lines smaller.

**Round 11** (the same non-author reader, on the simplified code, tests and texts; codex, verdict SERIOUS ISSUES; the constitution check).

The non-author reader held it for two points and agreed with every removal:
- A hooks file Instar cannot read was replaced without a copy. It is now saved beside the new one.
- The spec claimed a test of the hook's literal shape that did not exist. It does now.

Codex, three design points:
- *A refusal longer than 64 KB inside exit-0 JSON would read as advice.* Neither guard refuses inside JSON; both use exit 2. The spec now says exactly that instead of "it decides nothing".
- *The merge condition named an unproven tool, and the run predates the simplification.* The condition is reworded. The removed parts do not change what the run established about the engine, and the four cases are run again on the released package before Antigravity is switched back on for the development agent.
- *Gemini's redaction could hide a deliberately empty token.* Gemini only; handed to that change.

Constitution check, 14 flags:
- Changed in the text: the 64 KB statement (Rule 42); the unknown-tool routing is now named as stricter than Claude, with its reason (Rule 4); the approval is renewed for this text (approval date).
- Inherited, the same on Claude and Codex, not changed here: a session can edit its own hooks, another hook can change a command, the command guard matches patterns (Rule 86).
- Gemini only, not in this pull request: the folder redirect (Rule 103).
- Kept, with reasons: fixed time budgets, because a call that runs out can be retried (Rule 57); blocking a delegation tool whose child escapes the hook, which the live run showed is not needed on Antigravity (Rule 114); refusing to start without the hook, which the conversation is told and which takes a missing node, a missing adapter file, a lock that stays busy or a failed write (Rule 15); live on release, under the owner's parity rule (Rule 72); a live run per engine version and not on a timer (Rule 43); shared account homes carry no agent's name or content (Rule 123).
- The owner's instructions cited in the spec are traced to their logged messages in the agent's private record, which the constitution keeps out of public text (Rule 121).

The same reader then read the fixes: PASS on tree e4a94be8, with three wording points, folded in.

**Verdict.** Converged at round 11 on the Antigravity half. The Gemini half keeps its own live run and its own review of the token point before it ships.
