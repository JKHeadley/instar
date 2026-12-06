# Side-Effects Review — The circling watcher reads Codex sessions and keeps would-nudge excerpts

## Summary of the change

Tier 1 (CMT-2299 <!-- tracked: CMT-2299 -->): a reversible reader change in a dark, log-only research instrument. Files: `src/core/JevCirclesShadow.ts` (the transcript path check also accepts `<.codex*>/sessions/YYYY/MM/DD/rollout-<ts>-<session id>.jsonl`; `buildActions` also parses Codex `response_item` records — code-mode `custom_tool_call` `exec` shown by its first `tools.<name>(` call, `function_call`, their outputs, assistant `output_text` notes; a non-zero `exit_code` (searched at both ends of the output, since code mode prints it before the command's output) or `exited with code N` flags ERROR; wait/sleep/plan/clock/MCP-listing calls are skipped; a would-nudge appends `{ts, session, pCircling, label, window}` to `.instar/logs/jev-circles-excerpts.jsonl`, mode 0600, capped at 20 MB, with one `excerpt-file-full` row in the main log when the cap stops it), `src/scaffold/templates.ts` + `src/core/PostUpdateMigrator.ts` (the awareness card names Codex and the excerpt file; existing agents' generated card is replaced once by marker), `tests/e2e/jev-circles-shadow-lifecycle.test.ts` (card migration), `site/src/content/docs/features/jev-circles-shadow.md` (feature page names Codex sessions and the excerpt file), `src/server/fileRoutes.ts` (the excerpt file is never served), `tests/unit/file-routes-never-served-jev-circles-excerpts.test.ts`, `docs/specs/jev-circles-shadow.md` (path shape, framework generality, excerpts), `tests/unit/jev-circles-codex.test.ts` (new). About 150 runtime lines.

Why: the Jev review of 2026-11-26 found the watcher blind on Codex sessions. Studio log copy of 2026-12-03: 905 of 949 no-transcript skips are Codex thread ids; since 2026-11-30, 351 of 6,089 rows are no-transcript skips. A Studio Codex PostToolUse hook event carried `transcript_path` = the rollout file, which the old check rejected. The commitment also asks for a scrubbed excerpt on would-nudge rows so they can be graded.

## Decision-point inventory

None that gates anything. The watcher is signal-only and delivers nothing; this change widens what it can read and what it records.

## 1. Over-block

None: the change only admits Codex paths the old check refused.

## 2. Under-block

- A Codex code-mode script that runs several tools is shown by its first real tool call only. A loop hidden in the later calls of one script is under-shown. Accepted: 705 of 3,176 real exec calls held more than one call, mostly an `exec_command` followed by `text()`.
- Codex windows were not part of the held-out measurement, so the 0.5 threshold is unvalidated on Codex. That is what the excerpts are for; the spec says the Codex rate is graded separately.
- Gemini sessions remain unread (one `no-transcript` row each), stated in the spec.
- A code-mode script that prints only the command's output carries no exit code; then only the keyword guess applies (shell commands only). Stated in the code comment.

## 3. Level-of-abstraction fit

The reader lives in the one module that builds the window; the hook payload already carries the path. No new route, hook or config.

## 4. Signal vs authority compliance

Reference: `docs/signal-vs-authority.md`. Pure signal: no session, person or topic receives anything, and no decision path reads the log or the excerpt file. No authority added.

## 4b. Judgment-point check

The judgement stays with the model's five-label answer; this change only feeds it windows from more sessions.

## 5. Interactions

- Path guard: the Codex branch requires a `.codex*` home, a `sessions` folder, numeric YYYY/MM/DD folders, a `rollout-` name ending `-<session id>.jsonl` and a UUID session id, re-checked on the symlink-resolved path by the existing `readTail`. A test reads a real file through it.
- Daily cap and in-flight bound are unchanged, so more readable sessions means more checks within the same cap (2000 a day). The Studio log already holds 16 daily-cap rows since 2026-11-20; Codex sessions now compete for it with Claude sessions. Accepted: the cap is the spend bound by design.
- `summarizeCirclesLog` and the read route do not read the excerpt file; the main log rows are unchanged, so the summary and the cap seed are unaffected.
- The Claude parsing branch is unchanged; a Claude transcript test still passes in the new file and the existing harness-format tests are untouched.

## 6. External surfaces

One new local file, `.instar/logs/jev-circles-excerpts.jsonl`, holding scrubbed windows (the same text already sent to the vendor on every check). It sits under `.instar/logs/`, which the `.gitignore` written by `init` excludes, not the project-root `logs/` folder the main log uses, and is created owner-only (0600). The server reads files as its own user, so the mode alone does not keep it out of the dashboard File Viewer (whose default allowance is the whole project): `src/server/fileRoutes.ts` NEVER_SERVED_PREFIXES now names it (both roots, any rotation, config-immune), which refuses read, download, link and edit and hides it from listings, including through symlinks (Studio review c6272eb9). The file never grows past 20 MB: a row that would cross the cap is dropped, and the main log says so once per process (`excerpt-file-full`). More checks are sent to the vendor (Codex sessions), within the existing daily cap. The awareness card said the instrument reads Claude Code sessions and "only writes a content-free row"; both are corrected in the template, and `migrateClaudeMd` replaces an existing agent's generated card once (an edited card without the old marker is left alone). The Codex and Gemini instruction copies take sections by heading and already carry this card's heading, so an existing copy keeps its older wording until that copy is regenerated.

## 6b. Operator-surface quality

No operator surface changes.

## 6c. Delight the user

The measurement now covers the sessions doing most of the work, so its answer is about the real workload.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design, as before: each machine reads the transcripts of the sessions it hosts from its own disk and keeps its own log and excerpt file.

## 8. Rollback cost

Revert the commit (the replaced awareness card stays in its newer wording until the next card change). The excerpt file can be deleted; nothing reads it on a decision path. `intelligence.jevCirclesShadow.enabled: false` stops the instrument at once.

## Conclusion

Ship. Removes the instrument's largest blind spot and makes its would-nudges gradeable, with the same read and scrub guards.

## Second-pass review (if required)

The change touches a watcher, so a second pass was run: see `upgrades/reviews/jev-circles-codex-independent.md`.

## Evidence pointers

- Studio log copy and hook event (2026-12-03), cited above.
- `tests/unit/jev-circles-codex.test.ts`.
- Replay over real Codex rollout files on the Mini: shell commands, patches, `write_stdin` polling and MCP calls render into windows.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. A reader that knew one transcript format, extended to the second framework.
