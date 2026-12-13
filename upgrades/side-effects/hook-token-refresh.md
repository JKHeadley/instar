# Side-Effects Review — five server-asking hooks retry once with the current token

**Version / slug:** `hook-token-refresh`
**Date:** `2026-12-10`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message dc5578aa`

## Summary of the change

New src/core/hookTokenRefresh.ts holds one plain-JavaScript snippet (`instarFetch`, `instarTokenRefused`, `instarCurrentToken`, `instarNoteTokenRefused`). It is written into the generated standdown-guard, response-review, attribution-gate and stop-gate-router hooks (src/core/PostUpdateMigrator.ts) and org-policy-gate (src/core/OrgPolicyGateHooks.ts), and each of their server calls goes through `instarFetch(hookName, heldToken, (t) => fetch(... 'Bearer ' + t ...))`. When the answer is 401, or 403 with `error: 'Invalid auth token'` (the server's stale-master-token answer, src/server/middleware.ts), the snippet runs `.instar/scripts/secret-get.mjs authToken` once (1 s limit, stderr discarded) and, if that token differs, asks again. If the server still refuses, the hook receives that response and does what it did before; one JSON line `{at, hook, session, status}` is appended to `.instar/state/hook-token-refused.jsonl`, once per session and hook. Named harm prevented: these checks were silently skipped for a session holding an out-of-date token (Chief 264ef17d; one such session on the Studio, 9 Dec), so a wrong message or action could pass unchecked with no record.

fold-marker-guard, listed earlier with these, makes no server call (it reads a marker file only) and is unchanged.

## Decision-point inventory

No decision point changes what it allows or blocks. The retry only replaces a stale credential with the agent's own current one; the server still decides. A 403 with any other error is not retried.

## 1. Over-block

None added. Chief 264ef17d: no hook moves from let-through to block. When the retry also fails, each hook gets the same refused response as today and takes its existing path.

## 2. Under-block

None. Where a check was being skipped, it now runs.

## 3. Level of abstraction

One shared snippet, interpolated into each generated hook, so the five hooks cannot drift apart. The server is unchanged.

## 4. Signal vs authority

The server keeps the authority. The degradation line is a signal only.

## 5. Interactions

external-operation-gate already has its own retry (#4518) and is unchanged. The secret store read costs about 0.07 s on the Studio and happens only after a refusal. Built-in hooks are rewritten on every update, so existing agents receive this on their next update (Migration Parity, hook scripts).

## 6. External surfaces

One local child process after a refusal, and one append to a file under .instar/state. No network, route, config or message to a person.

## 7. Credentials

Neither token is written to stdout, stderr, a log, the degradation line or the transcript. The store's stdout goes only into a local variable; its stderr is discarded; the line holds time, hook name, a charset-clamped session name and the HTTP status. The unit test checks every 8-character run of both test tokens against the record file, stdout and stderr in the retried, store-failed and store-stale cases.

## 8. Rollback cost

Revert the commit; the next update rewrites the hooks to today's text. The record file can be left or deleted.

## Tests

tests/unit/hook-token-refresh.test.ts: a refused token is retried once with the current one and nothing is recorded; a current token is asked once; a failed or stale store returns the refusal and records exactly one line per session and hook over three calls; a 403 with another error is not retried; no 8-character token run leaks. Wiring: each of the five generated hooks contains the snippet, routes every Bearer through `instarFetch` with its own name, and passes `node --check`.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message dc5578aa, 10 Dec 05:24 PT: CONCUR at tree 03bc94fe, no named real harm. Checked: secret-get.mjs runs with no token in argv, stdio ignore/pipe/ignore, result only in a local; tokens appear only in the Bearer header to 127.0.0.1; the record line holds {at, hook, session, status}, capped at 256 KiB and once per hook and session; a still-refused response is returned unchanged, so each hook's refusal path is as today; a 403 counts as refused only with the Invalid auth token body; the snippet sits after the shebang and holds no backtick or dollar-brace. One review round, done.
