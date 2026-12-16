# Side-Effects Review — pool reads of another machine's own routes go over the signed mesh

**Version / slug:** `pool-route-get-signed-reads`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Identity and Security Levels (non-author)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 every pool view read of another machine's routes was refused with 403 in all six machine pairs, because each machine has its own API token and the pool fan-outs sent the asking machine's token by bearer — surface: src/server/poolPeerFetch.ts and five direct peer fetches (provenance, playwright accounts, repos, relogin events, evolution archive), served by a new signed mesh verb pool-route-get

## Summary of the change

A new read-class mesh verb, `pool-route-get {path}`, lets a registered same-operator peer ask for ONE of this machine's own read-only GET routes. Both sides check the path against an exact allowlist (src/core/poolRouteGet.ts): 14 routes, each with only the query shapes its pool callers send, required keys included. The answering machine reads its own route on 127.0.0.1 with its own token, as a GET that never follows a redirect; it bounds the body while it streams in (4 MiB in UTF-8 bytes), redacts the parsed JSON's decoded strings and keys (token and dashboard PIN, numbers kept), and bounds the encoded answer again. No token travels.

On the asking side, poolPeerFetch and the five direct fetches call signedPoolRouteGet first. It classifies the target: `allowed` goes signed; `managed-refused` (a managed route with a query, id or path no caller sends, or any path URL normalization would rewrite) throws before any mesh call; `unmanaged` (a route this verb does not cover) keeps the old read unchanged. When no signed mesh is installed (single machine, tests) every read is unchanged.

## Decision-point inventory

- classifyPoolRouteGet: allowed / managed-refused / unmanaged. Canonical-path check first, then the exact route, then the id-route family (an invalid episode or topic id is managed-refused), then the query shape.
- signedPoolRouteGet: allowed → signed; managed-refused → throw; unmanaged or no mesh → null (old read).
- createPoolRouteGetHandler (answering side): anything not allowed → path-not-allowed with no local read.
- MeshRpc RBAC: the verb is in the registered-peer read case with subscription-pool-pull; meshVerbFenceClass read.

## 1. Over-block

Managed reads have NO bearer fallback: a peer not yet updated (no verb) fails those reads until it updates. Those reads already 403 there today, so nothing working is lost. An operator-typed relogin episode id outside [A-Za-z0-9._:-]{1,128} now fails the cross-machine events read instead of trying bearer.

## 2. Under-block

The verb reads only the allowlisted GET routes with their caller shapes. Review found and closed: query-optional shapes reaching the full profile listing (which can write the registry) and the whole board; redaction on serialized text (a PIN inside a number broke JSON, escaped secrets evaded matching); an unbounded text() before the size check; dot segments in the episode id; an invalid id falling through to bearer. Each has zero-call refusal tests.

## 3. Level-of-abstraction fit

Reuses the existing signed-read path (_meshSignedRead client, _servePoolReads with the same clean redaction) and the shared poolPeerFetch helper, so the five fan-outs through it change in one place.

## 4. Signal vs authority compliance

The mesh envelope verification and RBAC stay the authority; the allowlist narrows what that authority can read. Mesh answers are unsigned, so no answer can cause a token to be sent (SEC-114).

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

poolPeerFetch callers with a bearer and a managed path now get a synthetic Response from the signed answer, read exactly as before, or a throw the callers already report as that machine's failure. The evolution archive keeps its streaming byte bound on the signed Response. The history pool read (signedThenBearer) is unchanged; only its bearer arm now goes signed when it is a managed path.

## 6. External surfaces

None outside the mesh between this operator's machines.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No new operator surface; pool views that showed every other machine as refused now show their data.

## 7. Multi-machine posture (Cross-Machine Coherence)

Needs both machines updated for a managed read to succeed; until then that read fails as it does today. No state replicated, no token shared.

## Review fix (group E, 15 Dec 2026)

A non-author review of the group found that the `/attention` status allowlist accepted only lowercase values, while `GET /attention` uppercases its filter before the pool merge builds the peer path. So `/attention?status=OPEN`, which the Needs list, the Machines page and learned.js all send, was refused before any mesh call and every peer landed in `pool.failed`. The status pattern now accepts upper and lower case letters, underscore and hyphen, up to 32 characters; empty, repeated, fragment and malformed values stay refused (checked offline through classifyPoolRouteGet). The caller-path test now lists `/attention?status=OPEN`, `IN_PROGRESS` and `WONT_DO`, the forms the pool caller really sends.

## 8. Rollback cost

Revert the commit; reads go back to bearer (403 between machines). No state or config change.

## Migration parity

Code only; no config, hook or template change.

## Unverified, stated plainly

The allowlist, redaction and byte-bound cases were replayed with plain node (74 cases, 0 wrong); the vitest unit and two-server integration tests are run by the Turns screen. Not exercised live between real machines.

## Seen before

- **Searched:** refused-peer v4 (group E place 1), the existing signed reads (subscription-pool-pull, topic-history-pull, line-episodes-pull), open pull requests on poolPeerFetch.
- **Found:** none found for these routes (searched 15 Dec 2026); signed reads already serve the account, history and transcript views, and refused-peer v4 does not cover these routes.
- **Differs:** the first signed read of arbitrary allowlisted routes, with no bearer fallback.

## Conclusion

Pool reads of another machine's own routes work between machines with different tokens, and no token leaves the machine.

## Second-pass review

**Reviewer:** Identity and Security Levels (non-author), 15 Dec 2026: CONCUR on head 38d20e38, static (8e4bee75). Held three earlier versions, each upheld by the Chief and fixed with zero-call refusal tests: optional query shapes, serialized-text redaction and an unbounded body (v1); dot segments in the episode id (v2); an invalid episode id classed as unrelated and sent by bearer (v3).

Group E review fix (status case): Identity and Security Levels (non-author) CONCUR, 15 Dec 2026, static: traced the uppercased status through attentionPoolMerge and checked the worktree classifier, 14 cases including OPEN, IN_PROGRESS, WONT_DO, lowercase, the length boundary, duplicate and extra parameters, whitespace and fragments.
