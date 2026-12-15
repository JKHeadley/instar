# Side-Effects Review — caller record for the agent token

**Version / slug:** `auth-caller-record`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Increasing Throughput (built code); Identity and security levels (design)`

**Change class:** capability — ladder: not applicable: an always-on hourly record of agent-token callers that has no switch to ship dark

## Summary of the change

The server recorded nothing about the caller of an authenticated request. When an agent token was exposed, nobody could tell whether it was used or from where. The only trace was a deprecation `console.warn`, which fires before the token is compared and only for callers that omit the agent-id header.

The change has three parts:
- A new module, `src/server/authCallerRecord.ts`, keeps an hourly in-memory aggregate of agent-token requests and flushes it on a timer to `<stateDir>/logs/auth-callers.jsonl`.
- `authMiddleware` takes one optional callback, `noteCaller`, called at its three agent-token outcomes: `accepted`, `wrong-token` and `agent-id-mismatch`.
- `AgentServer` builds the record, passes `note` to the middleware, and flushes it in `stop()`.

What a row holds:
- the hour, a fixed `credential: agent-token` label, the outcome, and the method (from a fixed list, otherwise `OTHER`);
- a route class: the first path segment, but only when it is a literal head of a route this app registers, otherwise `other`;
- the socket address (validated as an IP);
- any `cf-connecting-ip` or `x-forwarded-for` value, as an UNVERIFIED claim with its source (ambiguous or malformed values carry no address);
- whether the agent-id header was present, and a count.

It never holds the token or any prefix or hash of it, the query, bodies, cookies, or other header values.

## Decision-point inventory

- `routeClassOf`: **invariant**. It copies a segment only on an exact match with a registered literal route head. Nothing about the request can widen what is copied.
- `forwardedClaimOf`: **invariant**. It always labels the value a claim; it never decides trust.
- The per-hour key caps: **invariant** bounds (1,500 accepted and 500 refused keys, then one overflow row per group).
- No auth decision is touched. The callback is wrapped so a throw is swallowed, and it is called only after the middleware has already decided.

## 1. Over-block

None. The record never refuses, delays or changes a response. The unit test proves that a throwing recorder leaves both the 200 and the 403 unchanged.

## 2. Under-block

Not applicable: it blocks nothing.

What it under-records:
- Requests authenticated by other means: device signatures, machine auth, `mps_` and `dst_` session tokens, and the local MCP secret.
- Requests with no Authorization header.
- Tunnel callers: they show a loopback socket, and their forwarded address is only a claim.

The awareness entry states all of this.

## 3. Level-of-abstraction fit

It sits in the one place that knows the agent-token outcome (`authMiddleware`). The file I/O lives in its own module, behind a callback.

## 4. Signal vs authority compliance

Signal only. It holds no authority and feeds no gate.

## 4b. Judgment-point check

There is no judgment point. Every rule is deterministic and bounded (see the inventory).

## 5. Interactions

- **Route heads:** read from the app's own express 4 route table, cached by top-level stack size.
- **Deprecation warning:** the existing one is unchanged.
- **Hot path:** in-memory work only. Writes happen on a 5-minute timer (unref'd) and on `stop()`.

## 6. External surfaces

- A new file, `.instar/logs/auth-callers.jsonl`, plus `.1` and `.2` (mode 0600). At most about 15 MB per machine.
- No route, no reader, no config key, no dashboard.

## 7. Multi-machine posture

Machine-local by design.
machine-local-justification: physical-credential-locality — each server records the agent-token requests that reached its own socket. The record is evidence about that host's network exposure and has no meaning on another machine. The design reviewer ruled that no pool-wide reader is needed.

## 8. Rollback cost

Revert the commit. The log files left behind are inert.

## Conclusion

A bounded, private, observe-only record that answers "was the exposed token used, and from where" for future exposures. It cannot change any auth outcome.

## Seen before

- Searched: main history on 14 Dec for commits about a caller record, token use or bearer logging, and the source tree on main for any record of authenticated callers.
- Found: nothing that records who presented the agent token. The only trace is the deprecation warning in the auth middleware, which fires before the token is compared and only for callers without the agent-id header.
- Differs: this is the first record of agent-token use; it keeps the warning as it is and adds a bounded, hourly, machine-local count beside it.

## Second-pass review (if required)

**Reviewer:** Increasing Throughput session (non-author), static read of the built code on 14 Dec: CONCUR on the final diff fb163fbb, which differs from the earlier concurred cut only by one test assertion the reviewer asked for and then verified. The Identity and security levels session read the design before the build.
**Independent read of the design: concur with corrections, all applied.** The corrections were:
- a fixed route allowlist that never copies an unmatched segment, the first one included;
- forwarded values labelled as unverified claims with their source, rejecting ambiguous or malformed ones;
- only `accepted` establishes use;
- the hourly cap holds across flushes, with room kept for accepted traffic;
- rotated files at 0600;
- the log and every rotated file must be regular files: a link or a special file (such as a FIFO) at any of those paths is refused before anything is opened, moved or changed, the open never follows a link and never blocks, and the refusal is a write failure reported like any other;
- a write that stops short is continued until every byte is written, and a write that stalls is reported as a failure, never counted as written;
- a real-server wiring test.

## Evidence pointers

- `tests/unit/authCallerRecord.test.ts`: route classes (ids, word-only identifiers, unknown paths); route-head collection (params, regex routes, root and mounted routers); forwarded claims (single, multiple, both differing, repeated header, malformed); no token, cookie or agent id in a row; the cap across flushes and the flood; rotation and 0600; a write failure; a link at the log path and at a rotated path refused with the link target unchanged; a short write completed and a stalled write reported as a failure; middleware outcomes; a throwing recorder leaving responses unchanged.
- `tests/integration/auth-caller-record-wiring.test.ts`: a real `AgentServer` writes accepted and wrong-token rows by registered route class, records an unknown path as `other`, and never writes the token.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a new observability surface).
