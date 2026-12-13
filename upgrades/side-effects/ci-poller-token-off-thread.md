# Side effects: CI failure poller reads its GitHub token off the main thread

## What changes

- `src/monitoring/CiFailurePoller.ts`: on the default path the token is read by `resolveGitHubTokenOffThread`: `GITHUB_TOKEN` first, else an async child (`process.execPath`, 20 s timeout, 64 KiB stdout cap) imports the compiled `core/ghToken.js` and writes only the token to stdout. The state dir reaches the child by env, never argv. The poller caches the token (or its absence) in memory for 5 minutes, as the shared runtime did. The gh call itself is unchanged.
- New test seams: `resolveTokenAsync`, `resolveGhExecutable`, `execFileImpl`. An injected `githubRuntime` without `resolveTokenAsync` keeps the old synchronous path, so existing tests run as before.

## Side effects, by real harm

- Machine down with no way back: none. One extra short-lived node process every 6 h on the lease holder only, bounded by its timeout.
- Data lost: none. Lease gate, repo regex, flaky guard, write cap and loop self-exclusion are untouched.
- Owner item or credential: the token crosses a stdout pipe between the server and its own child and is never logged. The child's stderr (ghToken's own non-secret warning) is captured and dropped. The child inherits the server's env, as the gh call already does.
- Wrong message to a person: none.
- Money: none.
- A failed, slow or empty token read skips the poll through `onError` with `github-auth-unavailable`, as before; no gh call is made.

## Rollback

Revert the commit. Nothing else depends on the new seams.

## Second-pass review

**Reviewer:** independent general-purpose review subagent (non-author), 2026-12-10 07:53 PT

Verdict: CONCUR, no real harm. Traced the production wiring (`AgentServer.ts` passes neither `githubRuntime` nor `resolveTokenAsync`), so a tick makes no synchronous keychain, vault or subprocess read; the token crosses only the child's stdout pipe and never argv, logs or `onError`; the tick body (lease gate, repo regex, flaky guard, write cap, self-exclusion) is untouched; the new tests cover token present, null and throwing reads, and existing expectations are unchanged. Nit, not a harm: a stray `console.log` in the child would read as a bad token, so gh fails and the tick fails open.
