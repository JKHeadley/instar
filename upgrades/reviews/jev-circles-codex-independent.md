# Independent second-pass review: jev-circles-codex (Codex transcripts + would-nudge excerpts)

Round 1

Reviewer read only: `git diff` of `src/core/JevCirclesShadow.ts` and `docs/specs/jev-circles-shadow.md`, the new test, the side-effects, ELI16 and next files, the existing `jev-circles-shadow` tests, `durableSecretScrub.scrubForStore`, the server wiring and the awareness card in `src/scaffold/templates.ts`. No tests, tsc or builds were run.

## Path guard: sound

- `isSessionTranscriptPath` (Codex branch) needs: an absolute and normalised path (so `..` is rejected, test line 79), a UUID session id, `parts[n-6]` starting with `.codex`, `parts[n-5] === 'sessions'`, numeric YYYY/MM/DD, and a final segment `rollout-*-<sid>.jsonl`. A `.jsonl.bak`, a wrong depth, a non-`sessions` folder or a non-`.codex*` home all fail. The Claude branch is unchanged and is tested first.
- `readTail` resolves symlinks with `realpath` and runs the same check on the result before `open`. A symlink inside the tree that points outside it is refused. The race between `realpath` and `open` is the same as before this change and is local only.
- "Another session's file" works the same way as on the Claude side: the hook payload supplies both the session id and the path, so a file is read only when its name carries the id that was reported. This is no weaker than the existing Claude guard.
- Small, harmless: `rollout-<sid>.jsonl` with no timestamp also passes, because `'rollout-'` ends in `-`.

## Secret exposure in the excerpt: correct

- `writeExcerpt` stores `window: scrubbed.text`, which is the same string sent to the vendor in `body.state`. Each field was also scrubbed first through `clean`, `scrubRaw` and `SECRETISH`. No unscrubbed text reaches the file. The extra fields (`ts`, `session`, `pCircling`, `label`) carry no content.
- Low: the file is written with the default mode (0644 under a normal umask), the same as the main log. Scrubbed command lines, file names and 110-character assistant notes are now stored on disk where any local user can read them. Use `mode: 0o600` on the first create, or record this as accepted.
- Low: when the file reaches the 20 MB cap, it stops growing with no row, notice or rotation. At the daily cap of 2,000 would-nudges and about 6 KB per row, it could fill in about 2 days, and after that grading data stops arriving without anyone being told. The side-effects review mentions the cap but not this silent stop.

## Parser correctness

1. **Code-mode exit-code detection reads the wrong end of the output** (`src/core/JevCirclesShadow.ts`, the `exit` line in the `custom_tool_call_output` branch: `/"exit_code"\s*:\s*(-?\d+)/.exec(out.slice(-2000))`). In the real code-mode output (`{"chunk_id":…,"wall_time_seconds":…,"exit_code":0,"original_token_count":…,"output":"…"}`), `exit_code` comes *before* `output`. So any command whose output is longer than about 1,900 characters pushes `exit_code` outside the last 2,000 characters, and a non-zero exit is never seen. Concrete failing input: `shell('npm test', 1, 'x'.repeat(3000))` gives `isError=false`. The `Bash` keyword fallback (`ERR` on `r.slice(-600)`) then catches it only if an error word happens to be in the last 600 characters. Failing test runs are the typical long-output case, and they are what this instrument watches for. The `-2000` tail suits the older `shell` format (`{"output":…,"metadata":{"exit_code":…}}`), not code mode. Fix: search the start and the end (for example `out.slice(0, 2000)`, then `out.slice(-2000)`), and add a test with long output.
2. **The unified-exec `function_call` output is not parsed for its exit code.** Codex `exec_command` function output reads `Process exited with code N`. The fallback regex `/\bExit code:? (-?\d+)/i` needs the literal `exit code`, so `exited with code 2` never matches, and the `ERR` regex's `exit code [1-9]` misses it too. Concrete: `fcall('exec_command', {cmd:'pnpm build'}, 'Chunk ID: a\nWall time: 1s\nProcess exited with code 2\nOutput:\nbuild broke')` gives `flag: 'ok'`. The test at line 116 uses `code 0`, so it cannot catch this. Fix: also accept `/exited with code (-?\d+)/`.
3. The fixture's code is `text(r.output)` while its output is the full JSON object of `r`. That is consistent with the real sample in the brief, but if real scripts print only `r.output`, no `exit_code` appears at all and only the `Bash` keyword check applies. This needs no change, but the side-effects line "a non-zero `exit_code` flags ERROR" overstates how reliable that flag is.
4. Minor: `jsStringArg(code,'cmd')` takes the first `cmd:` anywhere in the script, not the one inside the `exec_command(...)` call. Shorthand `{cmd}` or a template literal falls back to `exec_command: <code>`, which is a non-`Bash` name, so the `ERR` keyword flag is not applied. This is acceptable for a first tool call, but it is inconsistent.
5. Correct as written: `patchFile` stops at a literal `\` (the escaped `\n` inside a JS string literal) and at a real newline. The freeform `apply_patch` custom tool (raw patch, non-JSON) goes through the `args = { input }` fallback to `patchFile`. The `CODEX_CODE` key (`\u0000codexCode`) cannot arise from a Claude input. If it did arrive in JSON args, the result would only be a different head string. The skip set holds `exec` scripts whose only tool calls are skip tools, which become `null`, and the note is reset. `local_shell_call` goes through `p.action.command[]`.
6. No Claude-parsing regression: the new branch runs only for `type === 'response_item'`, which Claude transcripts never use, and the Claude path is byte-identical after the `continue`.

## Would the tests pass as written? Yes, by hand trace

- Shell fixture: `jsStringArg` handles the `JSON.stringify` escapes, including the Bearer test, where `\"` is parsed back and `SECRETISH` redacts it. The output `exit_code:1` sits within the last 2,000 characters because the output is short, so the flag is `ERROR`, and the tail holds `FAIL parser.test.ts`.
- `codexLoop(10)` gives 20 actions (Patch at even positions, Bash at odd ones). The last 15 are positions 5–19, so the odd positions give 8 `Bash` errors, and Patch is `ok` because it is not named Bash and has no exit code. `errorActions: 8` is correct.
- Rendered window: `[Trying the parser fix again.] Edit parser.ts: patch => ok: …` contains `Edit parser.ts: patch => ok`, and `Bash: npm test -- parser => ERROR` is present.
- Skip test: `clock__curr_time`, `sleep` and `wait` all give `null`, and orphaned outputs are ignored, leaving only `['Bash: git status']`.
- Function-call test: `pyDumps` gives `{"to": "x", "text": "hello"}`, and the MCP exec head matches `/^mcp__threadline__threadline_history: const r = await/`.
- Real-file test: the file sits under `realpathSync(tmp)`, so `/var` to `/private/var` on macOS resolves to itself. Its parts give `.codex/sessions/2026/12/02/rollout-…-SID.jsonl`, so both guards pass, the real `readTail` is used (the harness leaves the key out when `readTail:false`), and a check row is written.
- Excerpt tests: `ts` equals the row `ts` (both are `t0`), and the main log has no `parser`. On cooldown, the second check is held (`COOLDOWN-1`), so the cooldown values are `[false,true]` with one excerpt. Cap test: a sparse 20,000,000-byte file means `size >= cap` returns early, the size is unchanged, and the row is still written.
- The ratchets: every new `catch` carries `@silent-fallback-ok` inside its braces.

## Side-effects review accuracy

- §6 says the awareness card is left unchanged because only "one word" ("Claude Code") is out of date. That understates it. The card (`src/scaffold/templates.ts:644` and `:3069`) also says the instrument "**only writes a content-free row** to `logs/jev-circles-shadow.jsonl`". That is now false: it also stores scrubbed windows in `logs/jev-circles-excerpts.jsonl`. An agent reading its card would tell a user that no activity content is kept on disk. This is an Agent Awareness accuracy defect about stored data, not a wording detail. Fix it through the awareness migration path, or record plainly that the card is now wrong.
- §5/§6 do not mention the two exit-code gaps above, the silent stop at the excerpt cap, or the file mode.
- Not mentioned: for a project-bound agent, `logPath` is `<stateDir>/../logs/`, which is the project root's `logs/`. Fifty-nine other features already write there, so this is a known convention. It is still the first file there holding transcript-derived text. Checked: the `.gitignore` that `init` writes (`src/commands/init.ts:607-616`) ignores `.instar/logs/` but **not** the project-root `logs/`. So, unless a separate rule covers it, a git-tracked agent home or project could commit or git-sync the excerpt file. Either add `logs/jev-circles-excerpts.jsonl` (or `logs/`) to the ignore rules, with a migration, or put the excerpt under `.instar/logs/`.
- Everything else is accurate: signal-only, no decision path reads the excerpt file, the summary and the cap seed are unaffected, the daily cap still limits spend, and rollback is a revert.

Verdict: CONCERN — code-mode exit_code is searched in the last 2,000 chars though it comes before the output (long failing runs read as ok), unified-exec "Process exited with code N" is unparsed, and the awareness card's "only writes a content-free row" is now false but the side-effects review calls it a one-word gap.

## Author response to round 1

- Exit code at the wrong end: `codexFailed()` searches the first 4,000 and last 2,000 characters (the whole output when shorter). Test: a failing command with 5,000 characters of output is ERROR, a passing one is ok.
- Unified exec: `exited with code N` is read. Test with codes 2 and 0.
- Excerpt file: created 0600 (test); at the cap one `excerpt-file-full` row is written to the main log per process (test); the server build keeps it under `.instar/logs/` (gitignored by init), not root `logs/` (test).
- Awareness card: template text now names Codex sessions and the excerpt file; `migrateClaudeMd` replaces a generated old card once by its marker (e2e test, idempotent). The Codex/Gemini copies keeping older wording is stated in side-effects section 6.
- The prints-only-output case is stated as a known limit in section 2.

## Round 2

Read only: `git diff` (JevCirclesShadow.ts, PostUpdateMigrator.ts, templates.ts, the e2e lifecycle test), the new unit test, the side-effects file, the site feature page and the tests that mention the circles card. No tests, tsc or builds were run.

### Round-1 concerns: closed

1. Exit code at the wrong end: closed. `codexFailed()` (`src/core/JevCirclesShadow.ts:266`) searches the whole output up to 6,000 characters, and beyond that the first 4,000 plus the last 2,000. Code mode's `exit_code` sits near the start, so it is always found. Test `jev-circles-codex.test.ts:99`: the output is about 5,130 characters (prefix plus JSON plus 5,000 `x`), so the whole string is searched and gives `exit_code:1`, which is ERROR. The `exit_code:0` case is ok, because `ERR` on the last 600 characters sees only `x` characters. The old `slice(-2000)` would have failed this test, so it proves the fix. Minor: at about 5.1 KB the test never takes the >6,000 slicing branch. `'x'.repeat(10000)` would cover it. This is optional, because the branch is trivially correct by reading it.
2. Unified exec: closed. The fallback regex `/\b(?:exited with code|Exit code:?)\s*(-?\d+)/i` matches `Process exited with code 2`, which gives true. Test :104 uses the output `build broke`, which contains no `ERR` keyword, so the ERROR really comes from the exit-code path. Code 0 gives ok.
3. Excerpt file mode: closed. `appendFileSync(..., { mode: 0o600 })` (:582) applies when the file is created, and the umask can only clear bits, so the test at :253 (`mode & 0o777 === 0o600`) holds on a fresh file.
4. Silent stop at the cap: closed. Trace of :238: the file is pre-sized to 20,000,000 bytes. Check 1 runs `over && !held`, then `writeExcerpt`, then `size >= cap`, then `excerptFullNoted = true`, then `skip(sid, null, 'excerpt-file-full')`. With `st=null` and `once=false`, it writes a row unconditionally. `advance(CIRCLES_COOLDOWN_MS)` makes `now - lastNudgeAt === COOLDOWN`, which is not `<`, so check 2 is not held. Its excerpt is refused again, and the flag stops a second row. Result: 2 would-nudge checks and 1 `excerpt-file-full` row, and the size is unchanged. This matches the test.
5. Excerpts in the git-tracked root `logs/`: closed. `buildJevCirclesShadow` passes `excerptPath: <stateDir>/logs/jev-circles-excerpts.jsonl` (:708). Test :259 pins it.
6. The awareness card's "only writes a content-free row": closed for the card. Both copies (`templates.ts:644` inline, `:3073` function) now name Codex and the excerpt file.

### New code

- `'excerpt-file-full'` does not affect the cap seed. `countCallsOn` counts only `check` rows plus skipped rows whose reason is in `CALL_REASONS` (:101/:551), and the new reason is not in that set. `summarizeCirclesLog` tallies `skipped[r.reason]` into an open record (:663), so the new reason simply appears there. No test enumerates the full reason list. `jev-circles-shadow.test.ts:298` lists only the call-failure reasons, and :425 uses `busy`.
- Marker loop: `JEV_CIRCLES_CARD_V1_MARKER` (`templates.ts:3067`) = `Every 5 tool actions in a Claude Code session, the server`. Both new copies read `in a Claude Code or Codex session, the server`, so neither contains the marker and the migration cannot loop.
- e2e migration (`tests/e2e/jev-circles-shadow-lifecycle.test.ts:96`): the old-card fixture contains the marker verbatim. `head` = the heading index, and `markerAt > head`. `end` = the first `\n\n` after the marker, which falls just before `## After`. The splice keeps `## Before\n\ntext\n\n` and `\n\n## After\n\nmore\n`, so the surrounding sections survive. Exactly one heading remains. On the second run the heading is present and the marker is gone, so neither branch fires and the file is byte-identical. The generated-template assertion holds.
- Template escaping: the inline copy adds `` \`.instar/logs/jev-circles-excerpts.jsonl\` ``, escaped like its neighbours. The function copy is a single-quoted string that adds no apostrophe. Both are valid.
- Old card wording pinned by other tests: none. `only writes a content-free row` and `Claude Code session, the server` appear only in the new e2e fixture and its negative assertion. The other tests that mention the card (`feature-delivery-completeness.test.ts:158`, `PostUpdateMigrator-retire-staged-features.test.ts:263/346`, `jev-correction-shadow-lifecycle.test.ts:228`) key on the heading or a synthetic paragraph.

### Remaining finding

- **Public feature page still states the round-1 falsehood.** `site/src/content/docs/features/jev-circles-shadow.md:8` says "Every five actions in a Claude Code session ... **It records only the answer**: the label, the confidence, and whether a nudge *would* have fired." The Safeguards list says only that the log is content-free and does not mention the excerpt file. This is the same defect class that round 1 raised for the card: a user-facing statement that no activity content is kept, while scrubbed windows are now stored. The file is not in the diff, and side-effects §6 does not mention it. Fix: two sentences on that page (Codex sessions; would-nudges keep a scrubbed, owner-only excerpt under `.instar/logs/`, capped at 20 MB). `docs/specs/jev-circles-shadow.eli16.md:20` is the historical ELI16 for the original change and can stay.

### Side-effects accuracy

It is accurate for the code: exit-code search at both ends, `exited with code N`, 0600, the one `excerpt-file-full` row per process, `.instar/logs/`, the card replaced once by marker, and Codex/Gemini copies keeping older wording until regenerated. §6 should also name the site feature page, once it is updated or the gap is recorded.

Verdict: CONCERN — the public site feature page (site/src/content/docs/features/jev-circles-shadow.md:8) still says the instrument "records only the answer" for Claude Code sessions; update it to name Codex and the excerpt file, as was done for the card.

## Author response to round 2

- Feature page fixed: `site/src/content/docs/features/jev-circles-shadow.md` now says Claude Code or Codex sessions, that the log records the answer, and that would-nudges keep a scrubbed, owner-only excerpt under `.instar/logs/` capped at 20 MB (new Safeguards line); the offline-test sentence now says the slices were Claude Code ones. Side-effects summary lists the page.

## Round 3

Read only: `git diff site/src/content/docs/features/jev-circles-shadow.md`, the author response to round 2, and the side-effects summary line. No tests or builds were run.

- The feature page is fixed (`site/src/content/docs/features/jev-circles-shadow.md:8`). It now says "Claude Code or Codex session" (a Codex session's rollout file). "It records only the answer" became "Its log records the answer", and a new sentence says a would-nudge keeps the scrubbed window in a separate excerpt file. Each statement matches the code: the main log is still content-free, and the excerpt is written only when `over && !held` (`JevCirclesShadow.ts:525`).
- The new Safeguards line (:17) matches the code: it holds the same scrubbed text sent to Jev (`window: scrubbed.text`), lives at `.instar/logs/jev-circles-excerpts.jsonl` (:708), is owner-only (0600, :582), is capped at 20 MB (:49), and the log notes the cap once (:577). The existing line "The log is content-free" stays true for the main log.
- The offline-test sentence (:10) now says "Claude Code activity slices". This is accurate and consistent with side-effects §2, which says the threshold is unvalidated on Codex.
- No test or script pins the old wording: a grep of `tests` and `scripts` for "records only the answer" and "656 real activity" finds nothing.
- The side-effects summary line (`upgrades/side-effects/jev-circles-codex.md:5`) now lists the page. The side-effects review is accurate.

Every round-1 and round-2 finding is closed.

Verdict: CONCUR

## Studio review finding (c6272eb9, withheld CONCUR on tree 1e1d9e1b) and ruling

The 0600 excerpt file could still be served by the File Viewer under its default `./` allowance, because the server reads it as its own user and the hard-coded protected paths did not cover it. Ruling: use the configuration-independent NEVER_SERVED_PREFIXES validator; test list/read/download/edit with permissive config, resolved aliases and an ordinary-file control; fix the 20 MB cap by including the next row's bytes before appending, with a near-full regression test.

## Author response

- `src/server/fileRoutes.ts`: NEVER_SERVED_PREFIXES gains `logs/jev-circles-excerpts` and `.instar/logs/jev-circles-excerpts` (no extension, so rotations are covered; isNeverEditable consults the same list). New test file `tests/unit/file-routes-never-served-jev-circles-excerpts.test.ts`: static deny (both roots, a rotation, upper case, edit) and not over-matching the main log; through the real routes under the default widest config: read/download/link refused (403, no content) for the direct path, a rotation, an innocent-named symlink and a symlinked directory; listings omit it (direct and through the symlinked folder) while listing the ordinary file; the symlink is hidden from its folder listing; save refused with the file unchanged; PATCH /api/files/config cannot re-admit it; control: an ordinary file in the same folder serves. On the previous tree these route tests fail (the file is served with 200).
- Cap: `writeExcerpt` now refuses when `size + bytes of the next row > cap`. New test: a file at cap minus 10 bytes stays at that size and the log notes `excerpt-file-full` once.

## Round 4

Read only: `git diff` of `src/server/fileRoutes.ts` and `src/core/JevCirclesShadow.ts`, `isNeverServed`, `checkRelativePathAllowed`, `validatePath`, `resolveListEntry`, the list, read, save, download, image, link and PATCH config routes, the new route test, the cap tests in `tests/unit/jev-circles-codex.test.ts`, the side-effects file and the spec section. No tests, tsc or builds were run.

### (1) Every route refuses the file

- `src/server/fileRoutes.ts:161-162` adds `logs/jev-circles-excerpts` and `.instar/logs/jev-circles-excerpts` to NEVER_SERVED_PREFIXES. `isNeverServed` (:182) lower-cases the path and tests `startsWith`, so the check does not depend on config.
- Requested path: `checkRelativePathAllowed` (Layer 3b, before the allowedPaths check) returns 403. `validatePath` runs it first (:279). Read (:914), save (:1010), download (:1279), image (:1350) and link (:1419) all go through `validatePath`, so they refuse the file whatever `allowedPaths` says. That is why the PATCH that narrows to `.instar/logs/` cannot re-admit it.
- Aliases: Layer 5e (:313) runs `isNeverServed` on `path.relative(realProjectDir, realPath)`. `docs/notes.md`, which links to the file, and `docs/lg/jev-circles-excerpts.jsonl`, reached through a linked folder, both resolve to `.instar/logs/jev-circles-excerpts.jsonl` and get 403. `realProjectDir` is also realpath'd, so the macOS `/var` to `/private/var` change does not break the relative path.
- Edit: `isNeverEditable` (:684) checks `isNeverServed` first, and save checks both the requested path and the resolved one (`relativeAfterResolve`). The save request is also refused earlier, at `validatePath`.
- Listing: `resolveListEntry` (:420) drops an entry whose requested path or resolved path is never-served. This covers both the project-root listing and the subfolder listing. Search uses the same helper.

### (2) Hand trace of the new tests

- Static tests: the direct path, `.jsonl.1` and the upper-case form all match a prefix, so `isNeverEditable` is true too. No other prefix covers `.instar/logs/` or `logs/`: the identity list has only `logs/identity-changes.jsonl`, and `keyMaterialPaths.ts` has no `logs`. So `jev-circles-shadow.jsonl` and `server.log` are false.
- Read, download and link for each of the 4 paths give 403 with an `{error}` body that does not contain the marker. The files exist, so 403 really proves the deny and is not a 404.
- List `.instar/logs`: the folder path is not a prefix match, because neither `startsWith` nor the exact-equality branch matches. It returns 200; both excerpt files are dropped, and `ordinary.log` is listed because it matches no default `blockedFilenames` pattern. List `docs/lg`: the pre-check passes and the folder resolves to `.instar/logs`, which is allowed and not never-served, so 200. Each entry's realpath is never-served, so it is dropped, and `ordinary.log` is listed. List `docs`: `notes.md` resolves to the excerpt and is dropped, so it is absent from `entries[].name`.
- Save: the CSRF header is `x-instar-request: 1` and the body is `{path, content}`, the same shape as `file-routes-never-served-key-material.test.ts:50/378`. It gives 403 and the file still holds the marker.
- PATCH: `liveConfig.set` is a stub that does nothing, so the request returns 200. The read is still 403 at Layer 3b, and the config is put back to `['./']`.
- Control: `.instar/logs/ordinary.log` gives 200, and `content` holds the line.
- On the previous tree nothing denied `.instar/logs/` or the linked paths. The server reads as the file's owner, so the 0600 mode does not stop it. Read would therefore return 200 with the marker, and the read, list and save tests fail there. The tests are real.

### (3) Over-matching

- With no trailing slash, the prefix matches only paths that start with `jev-circles-excerpts` in `logs/` or `.instar/logs/`: rotations, a `.bak` copy, or a folder named `jev-circles-excerpts-*`. These are all meant to be covered. `logs/jev-circles-shadow.jsonl` and `.instar/logs/jev-circles-shadow.jsonl` stay served (static test :35-38), and so do the `logs/` folders themselves. The prefixes are anchored at the project root, so a worktree's nested `.instar/logs/` is not matched. No excerpt is written there.

### (4) The cap

- `JevCirclesShadow.ts:577`: the code now refuses when `size + Buffer.byteLength(line) > EXCERPT_FILE_MAX_BYTES`, so after a write the file is at most the cap. Near-full test (`jev-circles-codex.test.ts:253`): the file is sparse at cap − 10 bytes, and the excerpt row holds a 15-action window, far more than 10 bytes. So the row is refused, the size stays at cap − 10, and one `excerpt-file-full` row is written. The old check (`size >= cap`) would have appended the row, so this test proves the fix. The at-cap test (:238) still gives 2 checks and 1 skip row.

### (5) Side-effects accuracy

- `upgrades/side-effects/jev-circles-codex.md:5` and `:45` are accurate: the excerpt file is never served from either root, rotations are covered, config cannot change that, read, download, link and edit are refused, listings hide it, links are covered, and a row that would cross the 20 MB cap is dropped with one notice in the log. The image route is not named but is covered by the same `validatePath`.
- Nit, not blocking: `docs/specs/jev-circles-shadow.md:187` says "appended to `logs/jev-circles-excerpts.jsonl`" and then, two lines later, "created 0600 under `.instar/logs/`". The server build uses `<stateDir>/logs/` (`JevCirclesShadow.ts:710`). The default with no `excerptPath` is beside the main log. Both are denied. Writing `.instar/logs/` at :187 would remove the ambiguity.

Verdict: CONCUR
