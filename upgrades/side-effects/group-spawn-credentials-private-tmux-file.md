# Side-Effects Review — Group: session credentials and task prompts reach tmux through a private file instead of a tmux client's argv, in SessionManager and in the pool and both headless transports

**Version / slug:** `group-spawn-credentials-private-tmux-file`

**Change class:** correction — corrects: observed: on 15 Dec 2026 at main cdc9d4bd, the four SessionManager launch paths (headless, rerouted, interactive, triage) and three callers outside SessionManager (the interactive pool, and the Anthropic and Codex headless transports) passed INSTAR_AUTH_TOKEN, a memory-session token, CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_API_KEY, other secrets or the whole task prompt as tmux new-session arguments, so each value sat in the tmux client's argv, readable by any process permitted to inspect that client's arguments for as long as the client ran — surface: src/core/SessionManager.ts runBoundedNewSession and the three execFileSync(tmuxPath, ['new-session', ...]) calls in src/providers/adapters/anthropic-interactive-pool/pool.ts, src/providers/adapters/anthropic-headless/transport/agenticSessionHeadless.ts and src/providers/adapters/openai-codex/transport/agenticSessionHeadless.ts

## What this composition holds

| Member | Record | Original commit -> replayed on this base |
|---|---|---|
| SessionManager's launches write the whole new-session command to a private file and run `tmux start-server ; source-file <file>`, so the client argv holds only the file path; new modules src/core/tmuxPrivateLaunch.ts and the import-free opt-in src/core/tmuxPrivateLaunchOptIn.ts | upgrades/side-effects/spawn-credentials-private-tmux-file.md (+ .eli16.md) | 6d749851 -> 835d3c9f |
| The interactive pool and the Anthropic and Codex headless transports launch tmux through the same private file | upgrades/side-effects/spawn-credentials-private-tmux-file-callers.md (+ .eli16.md) | 0d062f77 -> e786af55 |
| A write of the private file that makes no progress now fails immediately. Previously it could loop indefinitely because file preparation precedes SessionManager's tmux timeout (Identity's follow-up, recorded in the first member's record under "Rebase onto main 8e38d2a7 and review follow-up") | the first member's record | 024871c6 -> 57dabb31 |
| tests/unit/engine-cache-respawn.test.ts (on main since ae572a87, 16 Dec, after both members were reviewed) drove the real runBoundedNewSession against a fake tmux that failed only on a direct `new-session` call; with the private launch the client runs `start-server ; source-file <file>`, the fake exited 0 and the failed-create case stopped throwing (cred1b focused screen, 17 Dec: one failure, line 76). The fake now accepts a create only as exactly four arguments with a readable launch file in the private launch directory whose text equals the expected quoted command (compared, never evaluated), answers a duplicate create with status 1 and `duplicate session: <name>`, and gives a malformed launch, a direct `new-session` and an unexpected command their own statuses; the failed-create case checks the same thrown error for Command failed, status 1 and that exact stderr. Test-only; it models these outcomes only and claims nothing about real tmux. No direct-argument opt-in. Authored by One Decision Card (ODC) during composition | this record | new in this group |

Each member record names its reviewers and records its decision points, rollback and Seen before; the two members' 15 Dec traces stay in the tree as their original evidence. The group's self-action assessment follows below.

## Decision points
- **Base:** release main 269c9315. The three commits were replayed in order onto it with no conflict; each replayed delta matches its original by full blob id and mode (patch-ids 243e9992, d670689d, 3b0d2d5a), giving tree d7fc31cd. Attribution is unchanged (author Instar Agent (Echo) on all three), and the original commit ids are listed above.
- **One commit:** the group lands as one commit so that one record, one union trace and one screen receipt describe exactly the tree that is published.
- **Records:** no member record or code line changes in this group; it adds only this group record.
- **Scope of the guarantee:** it covers the launches these members changed: the four SessionManager paths and the three callers above. The Vitest setup installs an opt-in for listed test files. Direct arguments require VITEST, an approving callback and a caller using a non-built-in execFileSync.
- **Member reviewers:** first member: Safe Build Updates and Jobs and Projects (non-authors, 15 Dec 2026, CONCUR), Identity (rebase resolution 9431661b and the zero-progress follow-up 86309149); second member: Jobs and Projects and Safe Build Updates (non-authors, 15 Dec 2026, CONCUR).
- **Tests:** tests/vitest-setup.ts changes (it installs the test opt-in from the import-free module), so the whole suite is owed, not only the focused list.

## Self-action
unbounded-self-action: none; none added. No autonomous work or background retry is added. Each launch scans the private directory once for stale files. Each write must advance through a finite buffer or throw.

## Signal vs authority
Neither member adds decision authority: both change only how an already-decided launch command reaches tmux. No judgment, gate or refusal of a launch is added beyond refusing when the private file cannot be prepared safely, which reports through each caller's existing spawn-failure path.

## Multi-machine posture
Per machine and per user; nothing shared or replicated. Each machine's private launch file lives in a 0700 directory owned by that machine's user.

## Rollback cost
Revert the commit. No state, config or stored data changes. Cleanup attempts removal when the client returns or a write fails. A crash or failed removal can leave a file containing credentials or a prompt. Later launches attempt to remove matching files at least a minute old. Reverting restores argument exposure and stops that sweep. Remaining files need manual cleanup.

## Seen before

- **Searched:** the two member records' Seen before sections, the tmux clean-server car, the Claude child auth env-file pattern, the Antigravity environment allowlist and the existing redacted spawn errors.
- **Found:** (searched 2026-12-15, re-read 2026-12-17) the clean-server car accepted the spawn's own client argv as a residual of milliseconds; the SessionManager car left the callers outside it as a tracked follow-up. The second member migrated three of them: the interactive pool and the Anthropic and Codex headless transports. It checked the two Antigravity sign-in panes (the setup-wizard pre-wizard and the sign-in hand-off) and left them unchanged, because their -e flags come from the review allowlist, which drops every INSTAR_* name.
- **Differs:** this group lands both members together, so the seven launches found carrying a secret or a task prompt in argv (four in SessionManager, three outside it) all use the private file; the session environment is kept byte-for-byte, so no reader changes.

## Second-pass review

**Reviewer:** Machine Stewardship, independent non-author (it neither authored nor reviewed either member), 17 Dec 2026 — CONCUR on the static composition, pre-trace tree a89776c9 on 269c9315 (record 3233a9af, message f36871c5, body b0307f50): all three original/replay diffs identical by full blob ids and modes, authors unchanged; only this record added to d7fc31cd (19 paths); both member records, companion files and traces preserved, the two old traces together covering the 12 code paths and neither alone; one squash sound; seven launch paths, test opt-in conditions, write progress before the tmux timeout, self-action, unchanged authority, cleanup residual and rollback align with source; no code composition conflict. Static only: no tests or trace.

Jobs and Projects (non-author; it also reviewed both members on 15 Dec, so not independent of the member reviews) read the composition statically: replay by full blob id and mode, union coverage and code composition sound; its wording holds bf223c70 and 4244fc60 are applied verbatim and it confirmed them resolved on a89776c9.
