# Side-Effects Review — graph delegation tests use a short explicit tmux socket

**Version / slug:** `tmux-short-socket`

**Change class:** correction — corrects: observed: on 12 Dec 2026 conversation-graph-delegation-runtime failed 4 times on the Studio and conversation-graph-delegation-remote-runtime once on the M5 with tmux "error connecting to ... (File name too long)", because the socket path tmux built under TMUX_TMPDIR reached 110 and 157 bytes, past the 104-byte macOS limit — surface: the private tmux wrapper in three graph delegation tests

## Summary of the change

Test files only.
- New `tests/helpers/shortTmuxSocket.ts`: `shortTmuxSocketPath()` returns `<TMUX_TMPDIR>/t-<8 hex>` (the OS temp dir when TMUX_TMPDIR is unset). That drops tmux's own `tmux-<uid>/` level and the 40-character name, about 50 bytes shorter. If even that passes 103 bytes, it throws a named error saying the root is too deep.
- `tests/integration/conversation-graph-delegation-runtime.test.ts`, `...-remote-runtime.test.ts`, `...-lazy.test.ts`: the wrapper passes `-S <that path>` instead of `-L <name>`. Each test still owns its own server, and the existing `kill-server` cleanup is unchanged.

Harm prevented: a first-pass failure on main checks and shadow runs whenever the tmux folder is deep, which no amount of retrying fixes.

## Decision points
- **Stays inside the runner's folder:** the socket lives in TMUX_TMPDIR, the folder Local Verify (or a relocated, owner-checked root) already gives each lane, part and re-run. It never writes to a hard-coded /tmp, so it holds under temp-root containment on the M5. (Scaling's HOLD on tree a7ef00ff, which used /tmp directly.)
- **Reaper coverage unchanged:** an orphaned server's socket is still under the run temp folder, where `leftoverReaper` already looks. No prefix is widened.
- **A root too deep still fails, but by name:** about 50 bytes saved covers the 110-byte case. The 157-byte case means a TMUX_TMPDIR of about 98 bytes, which no socket inside it can fit. The error then names the root depth, so the fix goes to whoever sets that root.
- **No retry added:** the cause is deterministic (path length), so a retry would only hide it.

## Self-action
unbounded-self-action: closed. Tests only.

## Signal vs authority
No change.

## Multi-machine posture
`/tmp` exists on macOS and Linux CI; the path is short on both.

## Rollback cost
Revert the commit.

## Seen before

Searched: File name too long | tmux -L | TMUX_TMPDIR | socket-path limit (tests, src/localVerify, today's shadow report)
Found: `localVerifyTempRoot` (src/localVerify/orchestratorSeams.ts), which moved the verifier's temp root to /tmp after socket tests failed `listen EINVAL` under macOS's ~50-character per-user temp dir
Differs: that shortened the verifier's own temp root. These three tests still let tmux build its path under TMUX_TMPDIR plus `tmux-<uid>/` plus a 40-character name, which a shadow or nested temp root still pushes past the limit. An explicit short `-S` path removes the dependence on TMUX_TMPDIR entirely.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change. HOLD on tree a7ef00ff (a hard-coded /tmp socket defeats M5 temp-root containment), then CONCUR on exact tree a8ff3b8e, 12 Dec 2026 15:45 PT:

> Short -S socket stays in verifier-provided TMUX_TMPDIR and uses byte-length preflight; existing scoped reaper can still recognize the parent lv-* path. If that parent is itself too deep, the named error exposes the remaining host setup issue. Diff check clean; no runtime tests run.
