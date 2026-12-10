# Side-Effects Review — the external-operation gate retries with the current token and names a credentials refusal

**Version / slug:** `gate-hook-stale-token`
**Date:** `2026-12-09`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message 4ca996b2`

## Summary of the change

The generated external-operation-gate hook (template in src/core/PostUpdateMigrator.ts) asks POST /operations/evaluate with the session's INSTAR_AUTH_TOKEN. When the answer is 401 or 403 with no `action`, the hook runs `.instar/scripts/secret-get.mjs authToken` once (stdout captured, stderr discarded, 5 s limit) and, if that token differs, asks again. If the answer is still 401 or 403 with no `action`, the hook refuses with "the agent server refused the credentials of this session (HTTP <status>)" instead of "unknown action". Named harm prevented: a message to a person or agent that is never sent and never reported (Chief a3f01112: Scaling the Test Line's report sat unseen 21 minutes; its 7 guarded sends since 8 Dec were all refused this way).

## Decision-point inventory

One decision point, unchanged in what it allows: the gate's allow/block. The retry only replaces a stale credential with the current one from the same agent's store; the server still decides. A 403 that carries an `action` (a real block) is handled exactly as before.

## 1. Over-block

None added. A refused credential was already a block; only its words change.

## 2. Under-block

None. The retried request is judged by the same server with the agent's own current token, which is what a freshly started session already sends.

## 3. Level of abstraction

The fix sits where the token is used, in the hook. The server is unchanged.

## 4. Signal vs authority

The server keeps the authority. The hook only supplies a current credential and reports the refusal plainly.

## 5. Interactions

The other server-calling hooks (attribution-gate, standdown-guard, response-review, stop-gate-router, org-policy-gate, fold-marker-guard) treat a 401 as "no answer" and let the action through; none of them shows wrong words, so they are unchanged here and listed to the Chief for ranking. Built-in hooks are rewritten on every update, so existing agents receive this on their next update (Migration Parity, hook scripts).

## 6. External surfaces

One local child process, only after a 401/403: `node .instar/scripts/secret-get.mjs authToken` in the agent folder. No network, route, config or message to a person.

## 7. Credentials

Neither token is written to stdout, stderr, a log or the transcript. The store's stdout is captured into a variable that is cleared after use; its stderr is discarded; the block message carries only the HTTP status. The unit test checks every 8-character run of both test tokens against the hook's whole stdout and stderr in the retried, store-failed and store-stale cases.

## 8. Rollback cost

Revert the commit; the next update rewrites the hook to today's text.

## Tests

tests/unit/external-gate-stale-token.test.ts runs the generated hook with a stub server and a stand-in secret store: a stale token is retried once and passes; a current token is asked once; a store that fails or holds the same stale token gives the credentials block, not "unknown action"; no 8-character run of either token appears in the output.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 4ca996b2, 9 Dec evening: CONCUR at tree f41d10bf, no named real harm. Checked: secret-get.mjs runs through execFileSync with no token in argv; stdio ignore/pipe/ignore, so the store's stderr is dropped and stdout goes only into a local variable that is cleared after use; both tokens are used only as the Bearer header to 127.0.0.1/operations/evaluate; the new stderr lines carry only the HTTP status, service and action; the test checks every 8-character run of both tokens against stdout and stderr. Gate strength unchanged: the retry still gets the real server decision, a 403 carrying an action is untouched, a remaining refusal still blocks. One review round, done.

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message caa17ac1, re-review after the Turns run-431 syntax failure: CONCUR at tree c5884d62. Only the two stderr strings changed (no apostrophes, doubled newline escape); token handling and control flow identical to f41d10bf. No named real harm.
