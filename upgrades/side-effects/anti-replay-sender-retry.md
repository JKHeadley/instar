# Side-Effects Review — anti-replay sender retry (signed sequence refusals)

**Version / slug:** `anti-replay-sender-retry`
**Date:** `2026-11-29`
**Author:** `echo`
**Spec:** `docs/specs/anti-replay-sender-retry.md` (converged 2026-11-29T17:56:58Z over 6 rounds, approved by echo; not a constitution or protected-list amendment)
**Second-pass reviewer:** `independent general-purpose subagent, read-only (review 1, 2026-11-29 14:51 PST); a fresh review of the final tree before push; Identity and Security Levels on the PR (CoS f72179a2)`

## Summary of the change

Two signed requests from one machine can reach another machine in the wrong order: one over Tailscale, one over the tunnel, or two processes with drifted counters. The receiver then refuses the lower-numbered one as a possible replay. That refusal was final, so a message relay, a lease renewal, a handoff step or a pool pull failed for no real reason. On 2026-11-29 the Laptop and Mama refused Studio requests this way (403 "Anti-replay check failed").

What changes:
- **Receiver** (`machineAuth.ts`, `NonceStore.ts`): `NonceStore.validate` returns a typed `code`. On a `sequence` refusal, and only after the request's own signature has verified, the receiver records the refused nonce as used, with an fsync before signing. It then signs the refusal with its machine key over a domain-separated message. The message binds receiver, sender, refused nonce, body hash, refused sequence and its high mark. For 60 s of uptime, and until its wall clock is 60 s past the newest pre-restart record, it sends refusals unsigned (startup grace). Any failure while recording or signing sends the refusal unsigned.
- **Sender** (`signedMachineFetch` in `machineAuth.ts`): one shared helper signs each attempt from a `build()` closure. On a 403 carrying a refusal it verifies the signature with the caller's `expectedPeer` key; it never looks a key up by the id in the header. It then retries exactly once with a fresh nonce, a fresh timestamp and a sequence above the signed high mark. That only happens if the caller's abort signal has not fired and `mayRetry()` allows it. Anything else (an unsigned 403, a mismatched or bad signature, another status, a network error) returns as before, with one attempt.
- **Sequence source:** one shared counter, `max(now, previous + 1)`, plus a per-peer floor raised only by a verified signed high mark.
- **All 20 senders migrated** (spec §2.5): handoff, reply-marker, live-tail, identity (two), lease mesh and legacy, three message senders, the generation read, the pool pullers (`AgentServer.signedPoolPeerCall`), the desktop setup, availability and broker (`signedDesktopPeerFetch`), the recovery-channel pull and lease dialBack in `server.ts`, the CLI handoff (two), and the WebSocket stream-relay redial.
  - `signedDesktopPeerFetch` keeps #4155's sign-at-send: it runs the admission and connect checks first, then gives the helper only reachable ropes.
- **Records:** `logs/machine-auth-retries.jsonl` gets one row per retry outcome (`refusal-verified`, `retried`, `retry-accepted`, `retry-refused`, `retry-error`, `retry-prepare-failed`, `skipped-aborted`, `sequence-refusal-unsigned-grace`). The CLI writes to the same file with `source: cli`.
- **No-bypass tests:** `signRequest` may be called only in `machineAuth.ts` and `index.ts`, and `signRequestFor` only in `machineAuth.ts` and `DesktopMeshStreamRelay.ts`. A new direct signer fails the unit suite.

Tier 2 (authentication and cross-machine state). Roughly 34 files, about 2,300 lines added and 230 removed, most of it tests.

## Decision-point inventory

From the spec's "Decision points touched" table. Every one is an invariant on cryptographic evidence, not a heuristic:
- **The sender retries** only on a receiver signature bound to this attempt's sender, nonce, body hash and sequence. One retry, freshly signed.
- **The receiver signs** only on the typed `sequence` branch, after the request verified.
- **The receiver records the refused nonce as used.** This is stricter, never looser.
- **Startup grace:** refusals stay unsigned (today's behavior) until uptime and wall-clock conditions hold.
- **Verification key:** the caller's `expectedPeer` key only.
- **Receiver acceptance** is otherwise unchanged.

---

## 1. Over-block

The receiver now also refuses a refused attempt's own nonce if it reappears. That nonce was already refused, so no legitimate request is newly rejected. The sender gains attempts and never loses any. No issue identified.

## 2. Under-block

These still fail exactly as today:
- A second refusal of the retry. It's returned as is; there's no loop. The records measure whether a second retry would ever have helped.
- Refusals during a receiver's startup grace, which stay unsigned. They're recorded as `sequence-refusal-unsigned-grace` so they aren't mistaken for forgeries.
- Receivers on older releases: there's no signed header, so there's no retry.
- `Nonce already seen` and timestamp refusals, which aren't retried by design.

A forged or replayed refusal can't unlock a retry. The signature is bound to this attempt. A replay of an accepted request always gets the unsigned `Nonce already seen`, because the nonce is checked before the sequence; tests pin the check order and the retention bound.

## 3. Level-of-abstraction fit

Right layer. The refusal is issued by the machine-auth middleware, so the proof comes from there. Retrying in one helper rather than in 20 callers keeps the trust rule in one place. The no-bypass scan makes the single path structural, so it doesn't depend on people remembering it.

## 4. Signal vs authority compliance

- [x] No new blocking authority. The receiver's acceptance rule is unchanged, and it only becomes stricter by also recording refused nonces. The sender's retry acts only on a cryptographic signature from the peer it already trusts for acks, not on brittle text matching. The helper never parses the body.

## 4b. Judgment-point check

No static heuristic at a competing-signals point. The retry count of one is a fixed bound chosen for load (spec decision table), not a judgment.

## 5. Interactions

- **Lease hedge:** the losing attempt can receive a signed refusal and retry inside its own attempt. The hedge's abort signal stops a retry once a winner confirms (tested). The retry shares the attempt's `requestTimeoutMs` budget, so a renewal never runs past the self-suspend horizon. Before a winner confirms, a retry can deliver the same lease record a second time, which the hedge already does by design across ropes; the receiver's adopt is by epoch, so a repeat is a no-op.
- **Generation read:** the retry's nonce is bound into the proof (tested), and the shared rope budget is honored through `mayRetry()`.
- **Relay queue:** a re-sign failure is logged per address instead of ending the pass. The outcome is the same (unreachable); only the reason text differs (accepted).
- **Desktop ropes:** the retry runs only while more than one connect-check cap of budget is left, so a near-expired call keeps its 403 instead of turning into "unreachable".
- **Stream relay redial:** recorded as `retry-error` on an error or close before the socket opens, `skipped-aborted` after a cancel, and `retry-accepted` only after the guard.
- **Caller timeouts:** `attemptTimeoutMs` is the whole call's budget. The retry gets what is left and is skipped under a quarter of it, so no caller's timeout contract (lease TTL horizon, P19 brakes) is stretched. This is spec revision 9, from the final-tree review.
- **Receiver flush:** one fsync per sequence refusal, about 1,300 a day on the M5. The event-loop cost is measured in the throwaway-agent drill (maturation plan), not assumed.

## 6. External surfaces

- **Wire protocol:** two new response headers on a 403 the receiver already sends, `X-Machine-Auth-Sequence-Refusal` and `X-Machine-Auth-Last-Seen`. Older senders ignore them.
- **Files:** a new per-machine log, `logs/machine-auth-retries.jsonl`, holding machine ids, retry outcomes and timings; no message content.
- **Agents and users:** they see fewer spurious failures between machines. There's no operator action and no switch.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change. The fix removes failures that people saw as "message not delivered" or a handoff step failing; nothing on screen moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

- **The retry, the signed refusal and the sequence source:** unified, running the same way on every machine against every peer.
- **The retry record:** machine-local by nature; the signed pool read already proxies logs for cross-machine reading.
- **Mixed pool:** the retry takes effect only against upgraded receivers. Against an older receiver the sender behaves exactly as today, and the sequence change helps against any receiver.

## 8. Rollback cost

Revert and ship the next patch. There's no state migration; the nonce file format is unchanged. A refused nonce recorded as used expires like any other entry within 60 s. Mixed versions interoperate in both directions.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`**: `unbounded-self-action`.
- **`closure`**: `n/a`.
- **Reason:** the retry is one extra attempt inside a single caller-driven send, never a loop or a controller. It fires at most once per call, only on a receiver signature bound to that attempt. The retried response is returned as is, even if it is refused again. Nothing re-drives it, and no timer, notice, spawn or restart is added.

## Second-pass review

**Reviewer:** independent general-purpose subagent, read-only, given the spec and the diff but not my conclusions (2026-11-29 14:51 PST, tree on base 6ab40fd3d).

**Verdict:** no security hole and no double-execution path. One blocking finding (an integration test that faked only the monotonic clock) and ten non-blocking. All dispositions are recorded in the review record:
- Fixed: retry record order; stream-relay ending records; the no-bypass scan extended to `signRequestFor`; the receiver key fallback; the desktop retry budget minimum; the CLI recorder; and the spec's durability wording.
- Accepted with reasons: the relay re-sign logging and the lease late-confirm window.
- Finding 10 (missing tests): all done. That includes the four non-class senders in `tests/unit/anti-replay-inline-senders.test.ts`: the pool pullers as behaviour against a real local HTTP peer, and the CLI handoff, recovery pull and dialBack as wiring.

Concur, with the fixes applied. A fresh independent review of the final committed tree is required before push, because #4155's merge reshaped `signedDesktopPeerFetch`.

**Review 2** (independent reviewer, Claude Sonnet 5.5, read-only, on the final tree 6f94e3b06, 2026-11-29 19:56 PST): CONCUR, nothing blocking. Dispositions:
1. A key lookup inside the WebSocket redial handler (and in the senders that now read a key before sending) could throw on an unreadable identity file. In a `ws` event handler that is an uncaught exception. FIXED: `peerKeyOrEmpty()` turns a throw into an empty key, so the call is sent without a retry. It's applied at every lookup this change added; `server.ts` guards inline because it loads machineAuth lazily. Tested.
2. A per-attempt timeout let a refused-then-hanging call take about 2x `attemptTimeoutMs`, past the lease's self-suspend horizon. FIXED as spec revision 9: one shared budget, the retry gets what is left, and it's skipped under a quarter. Tested, including a hanging retry cut at the budget.
3. A lease hedge retry can repeat a lease body that another rope delivered before the winner confirms. ACCEPTED: the hedge already sends the same body on several ropes, and the lease adopt is idempotent by epoch.
4. An empty expected-peer key was safe only because `crypto.verify` throws on ''. FIXED: an explicit check, plus a test.
5. The no-bypass scan matches only the literal names. ACCEPTED for this PR: grep finds no hand-rolled signer, and the `X-Sequence` header is set only in machineAuth.ts, bodyBudget.ts and the relay.
6. `signedDesktopPeerFetch` would let a stray `initAtSend` replace its signed init. FIXED: the type omits it, and it's stripped at runtime.
7. The nonce file's first creation has no directory fsync. ACCEPTED: the startup grace covers a lost first entry.

**Review 3** (Identity and Security Levels, head 924197663, relayed by the Chief of Staff): HOLD, one blocking finding. `NonceStore.prune()` truncated and rewrote the nonce journal in place, so a crash or I/O failure during compaction could discard an unexpired reservation, and an unexpired accepted nonce too. The startup grace covers signing new refusals, not ordinary admission. The same in-place rewrite has been on main since February (4c71b0678); Identity rates it Medium and live, with no observed loss. FIXED in this PR: `prune()` writes the survivors to a sibling temp file, fsyncs it, renames it over the journal and fsyncs the directory. Any failure leaves the old journal and the in-memory set as they were, and the temp file is removed. It runs every 5 minutes on about a minute of nonces, so the syncs are small and bounded. Fault-injection tests in `tests/unit/nonce-store-compaction.test.ts` cover an injected compaction failure, a failed rename (crash before the swap), no in-place write, no leftover temp file, and a reservation recorded after a failed compaction surviving a restart. All 13 other unit test files that import NonceStore pass (257 tests).

**Review 3, round 2** (Identity, static, on c25b7f28c): CONCERN narrowed. The atomic replacement fixes the in-place truncation. Two points remained, both FIXED:
1. `fs.writeSync`'s byte count was ignored at both write sites, so a short write could be synced and published as a truncated compacted journal, or counted as a durable refused record. Both now go through `writeAllSync`, which loops on the remainder and throws if the disk accepts nothing. A refused record that fails this way is not durable, so the refusal goes unsigned.
2. The directory-fsync catch swallowed every error. Now only "not supported" codes are ignored (EINVAL, ENOTSUP, EOPNOTSUPP, EISDIR, EPERM, EBADF); a real I/O error is rethrown. The post-rename state is documented exactly: the journal already holds the compacted content, so a crash before the directory entry is durable can only bring back the old journal, a superset. `prune()` keeps its in-memory set.
New tests: a short first write still produces the complete journal; a write making no progress keeps the old journal and makes the refused record non-durable; a directory-sync EIO is not swallowed and the in-memory set is kept; an EINVAL directory sync is ignored.


**Verify run at 6d7e5855b** (Studio, 22:08 PT): one end-to-end file red, `tests/e2e/messages-cross-machine-wiring.test.ts`. It is a source-scan test that pins the exact text `{ redirect: 'manual' as const }` for required-generation relays in `CrossMachineRelayQueue`. The migration kept the behaviour but dropped `as const`. FIXED by restoring the exact form; every other assertion of that file was checked by the same patterns on this tree, and the verify run found no other red file.

**Review 3, round 3** (Identity, static, on 51d6d319a): a torn append could leave an unterminated fragment that swallows the next durable record on reload. Per the Chief of Staff, a fresh read-only auditor (Claude Sonnet 5.5) then listed every remaining write, fsync, close, rename and reload failure in `NonceStore.ts`, and all were fixed together:
- **Torn append (Identity):** every appended record, refused or accepted, starts with a newline as its record boundary. Loaders skip blank lines. Tests: a record after a torn one survives a reload, and so does an accepted nonce after a half line.
- **BLOCKING 1, an unreadable journal read as empty:** `existsSync` hid EIO, EACCES and ELOOP, so every old nonce was forgotten. Now only ENOENT counts as empty; any other read error throws, so the store fails closed. A symlinked journal is refused at start. Tests added.
- **BLOCKING 2, signing after a non-durable rename:** a real directory-fsync failure after compaction now marks the rename not yet durable. Until a directory fsync succeeds, a refused record does not count as durable, so no refusal is signed. Tested.
- **close fails after fsync:** the record counts as durable. Tested.
- **fsync fails after a full write:** the nonce is still kept in memory (refusing it again is safe); the refusal goes unsigned.
- **Memory and disk divergence:** prune keeps every in-window nonce held in memory (now a nonce-to-time map) and writes it back, so compaction never forgets one. Tested.
- **Torn line with a whole nonce string:** the nonce is salvaged on load and prune. Tested.
- **First creation:** the journal file is created at start and its directory fsynced once.
- **Timer:** a failing prune never escapes the interval; a failing compaction write leaves the journal and memory as they were.
- **Temp files:** each gets a unique name opened with `wx`; stale ones are swept at start. Tested.
- **Retention:** clamped to at least 2 x the timestamp window + 5 s. `nonce-store-config.test.ts` now pairs its 5 s retention with a 1 s window. AgentBus (2 x window) gains 5 s.
- **Future-dated records:** clamped to now when setting the startup grace.
- **Accepted as is:** accepted nonces are not fsynced (by design; reboot time covers it); one process per state directory (already required); the darwin fsync is not F_FULLFSYNC (bounded by reboot time).
- **Results:** 27 compaction and receiver tests, plus all 13 other NonceStore-importing unit files (257 tests), green.
