# Side-Effects Review — Project Momentum step 1, slice S2 (session write routes)

**Version / slug:** `project-momentum-s2-writes`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `required (authentication on a write path); see Second-pass review below`

## Summary of the change

Second build slice of docs/specs/project-momentum-registry-additions.md (§7 Write). It adds:
- `POST /work/projects/:key/momentum/nodes` and `POST /work/projects/:key/momentum/waits`, for a project session to write its own milestone node revisions and wait records;
- a pure session-to-project resolver (`ProjectMomentumSessionBinding.ts`);
- `ChiefOfStaffLoop.bindingSummary()`, a read-only view of a conversation's confirmed binding;
- a WriteDomainRegistry note.

Tier 2: authentication on a write path. Size: 2 new source files, 3 edited, 2 new test files, plus wiring test additions.

## Decision-point inventory

- **Who may write** is an invariant over an enumerable domain. It requires the session's own HMAC-signed bind token, which the server mints at spawn into that session's environment only. `:key` must be one of the token's own conversations. The token's session must be running. A complete Chief of Staff read must show a confirmed, open binding. Anything else is refused.
- **Writer role and conversation key** are stamped by the server. Body values for either are ignored.

No judgment point is added. The judge, wait checks and wakes are later slices.

## 1. Over-block

- A session spawned without a bind token (`omitAuthEnv`, or no bootstrap conversation) cannot write. This is intended: such a session has no proven conversation. The routes answer 401 `bind-token-required`.
- A session not bound to a confirmed project is refused, so a project must be confirmed in the Chief of Staff before Momentum records can be written. This is intended.
- A project closed in the Chief of Staff refuses writes. This is intended.

## 2. Under-block

- A session that holds valid credentials and is genuinely bound to the project can write any validated node or wait. Whether its waits are real is the judge's job (S4), not the route's.
- A bind token lives in the session's own environment. Any process running as the same OS user can read it, for example with `tmux show-environment -t <session> INSTAR_BIND_TOKEN`, as ConversationGraphDelegationRuntime already does, and can then write as that session. It can write only to that session's own conversations, only while a session with that tmux name runs, and only with a token minted at or after that session's spawn: a token left over from an earlier session that reused the name is refused. The 2-minute slack leaves one narrow case: if the session is respawned under the same tmux name within 2 minutes, a leaked token from the earlier session still passes. Even then it reaches only that session's own bootstrap conversations. The agent bearer token alone can't write. The bind secret rotates by deleting its file, which invalidates every token.

## 3. Level-of-abstraction fit

Authentication reuses the existing spawn-time bind token (`conversationBindToken.ts`). That is the same primitive that already scopes `POST /commitments` binds and one-off email to a session's own conversations. Binding reuses the Chief of Staff's own binding fold. The resolver only chains existing lookups. No parallel identity system is added.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. The routes hold authority over one thing: whether a write is accepted. That authority rests on HMAC verification of a server-minted token and an exact conversation match, not brittle pattern logic. No client-chosen identity is trusted. The written records are signals for later slices.

## 4b. Judgment-point check

None added.

## 5. Interactions

- `ChiefOfStaffLoop.bindingSummary()` does a complete read (`loadUnionComplete`), because the tail memo can drop an older binding. When the read is incomplete it throws, and the route refuses the write (503, retryable). It costs one complete read and one binding fold per write. Writes are rare and rate-limited per session (60 a minute).
- Writes go through the shared `ReplicatedRecordEmitter`. While the store is disabled the emit returns `disabled`, and the route reports "not written".
- No hook or tick is added.

## 6. External surfaces

- Two new POST routes. They are off by default and need session credentials.
- The WriteDomainRegistry note for `/work/projects/` names the new writes.

## 7. Multi-machine posture

Unified. Records are written to this machine's own `project-momentum-record` stream and replicate through journal sync. A session writes on the machine it runs on. The resolver reads the binding from the Chief of Staff union, which already includes peer streams.

## 8. Rollback cost

The routes are dark by default. Reverting the code removes them. Records already written stay inert in the journal, and older readers ignore them.

## Second-pass review

Reviewer: an independent reviewer subagent with no author context, 2026-11-28 16:02 PT, reviewing the uncommitted S2 tree.

First verdict: Concern raised (critical).
- The `LedgerSessionRegistry` session id is a client-minted UUID, not `claudeSessionId`, so real sessions could never write.
- `session-bind` accepts any UUID from any bearer holder and returns the cached token, so any bearer holder could pose as any session.

Resolution: the identity mechanism is replaced by the server-minted, HMAC-signed spawn-time bind token (`INSTAR_BIND_TOKEN`). The spec §7 is corrected to match.

The other findings are fixed:
- `bindingSummary` now uses a complete read.
- Dependencies must exist, and a cycle is refused at write time.
- A per-session write limit is added.
- The resolver comment no longer promises Slack.
- The integration test uses the real bind-token primitive: forged token, other secret, another real project's token, and the bearer alone are all refused.

Re-check (16:07 PT): concern raised. An app-bound session compared the bare uuid with the `app:` key, so it could never write. Fixed: the route uses the registry descriptor's prefixed `key`, and the test uses the real key form. Two low findings were also fixed:
- A token from an earlier session that reused the tmux name is now refused (mintedAt must be at or after the session's start, with 2 minutes of slack).
- §2 names the same-user `tmux show-environment` read plainly.

The rate-window map is also pruned now. The final verdict is recorded below.

Final verdict, same reviewer, 2026-11-28 16:08 PT: **Concur with the review.** The 2-minute respawn window it noted is stated in §2.
