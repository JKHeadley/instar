# Side-Effects Review — WSL desktop companion finds the interop socket before calling Windows

**Version / slug:** `wsl-desktop-interop-socket`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (diff only, no author context)`
**Tier:** 1 (narrow bug fix; a revert fully undoes it). Size: 3 source files changed, 1 new module, 2 test files; about 230 lines. Effort: one commit attempt planned; no spec rounds (Tier 1).

## Summary of the change

On a WSL host the agent server can run as a systemd user service, which starts without `WSL_INTEROP`. Without it every Windows program call (cmd.exe, powershell.exe, wslpath -w) fails at once. At boot, `src/commands/server.ts` runs `scripts/install-windows-desktop-companion.mjs --enable`; its first call, `cmd.exe /c echo %LOCALAPPDATA%`, exited 1 in about 9 ms on the Mama PC, the classifier fell through to `installer-process-failed`, the server set `remoteDesktop.enabled = false` for that run, and the Studio's peer desktop check got HTTP 503.

Changes:
- `src/core/WslInteropSocket.ts` (new): `ensureWslInteropSocket(env, dir='/run/WSL', procDir='/proc')` keeps a `WSL_INTEROP` that already names a socket (a PID-named one only while its PID is alive, so a leftover socket from an exited session is replaced); otherwise reads at most 64 entries of `/run/WSL`, keeps names matching `^\d+_interop$` that are sockets and whose PID has a `/proc` entry, picks the newest by mtime, sets `env.WSL_INTEROP`, and returns `kept | set | unavailable`. Never throws. `waitForWslInteropSocket` re-checks once a second for at most 20 s; `prepareWslInteropForServer` wraps it with one wait log line and one warning when nothing appears.
- `src/commands/server.ts`: one `await prepareWslInteropForServer()` statement inside the existing WSL + `remoteDesktop.enabled` block, just before the installer runs. It is a single statement because the enclosing function is at TypeScript's control-flow size limit (a `const` plus an `if` there produced TS2563).
- `scripts/install-windows-desktop-companion.mjs`: calls `ensureWslInteropSocket()` right after the WSL platform check; if the result was `unavailable` and the cmd.exe call fails, it throws `WSL interop unavailable`.
- `src/core/WindowsDesktopBootstrapStatus.ts`: two fixed codes, `wsl-interop-unavailable` and `windows-command-failed` (last in the list, so any more specific code wins).

## Decision-point inventory

- No gate, block or allow decision is added or changed. Remote desktop stays opt-in (`remoteDesktop.enabled` + `frontMachineId`) exactly as before. The classifier only maps more failures to fixed names; the set of safe codes grows by two.

---

## 1. Over-block

No new rejection. A host where interop already works keeps its `WSL_INTEROP` (`kept`). Non-WSL hosts never reach the code (both callers sit behind the WSL platform check).

## 2. Under-block

- If WSL's socket naming changes (no `<pid>_interop`), the helper reports `unavailable` and the install fails as before, now with a clear code.
- If two live WSL inits exist, the newest socket is chosen; either is a working interop channel for this distro.
- The newest live socket may belong to a WSL session that later exits. The value is set once per server process, so a Windows call made by the server after that session closes could fail until the next start or the next `ensureWslInteropSocket` call (which re-checks the kept socket's PID). The boot-time install runs at once, so it is not affected. Raised by the independent reviewer; accepted as a known limit for this fix because the Mama PC evidence shows the newest socket working.
- WSL1 has no `/run/WSL` sockets: there, boot waits the full 20 s, then the install runs as it did before.
- If no socket appears within 20 s, boot continues and the install fails with `wsl-interop-unavailable`; the next server start tries again.

## 3. Level-of-abstraction fit

Right layer: the environment is repaired in the server process that launches Windows programs, so the installer child and every later Windows call inherit it, for both ways Echo starts on the Mama PC (the systemd user service at WSL boot and Stewardship's standing-session boot unit). A systemd unit `Environment=` line would only cover one start path and would hard-code a PID that changes every boot.

## 4. Signal vs authority compliance

Not a decision point (see `docs/signal-vs-authority.md`). It repairs an environment variable and adds two diagnostic names; it holds no blocking authority.

## 5. Interactions

- The installer re-executes itself under `flock`; the child inherits the env the parent set and gets `kept`.
- `runPhase` passes `process.env` to powershell.exe, so it now carries the repaired `WSL_INTEROP`.
- Boot can take up to 20 s longer on a WSL host with remote desktop enabled and no socket; this happens before admission is wired, as the installer already did (up to 140 s).

## 6. External surfaces

The authenticated desktop diagnostic can now report the two new fixed codes. No paths or stderr leave the classifier (tested). The process environment of the server gains `WSL_INTEROP` on WSL hosts where it was missing.

## 7. Multi-machine posture

Machine-local by design: the interop socket belongs to this WSL instance and is read fresh at every boot. Nothing is replicated. The peer check on other machines benefits because the WSL machine's desktop now comes up.

## 8. Rollback cost

A plain revert and patch release. No state, config or migration is involved.

## Second-pass review

Independent reviewer subagent (diff only, no author context), 2026-11-29: CONCUR. Its point that a kept socket was not checked for a live PID was fixed in this change (with a test). Its point about the newest socket's session exiting later is recorded under Under-block.
