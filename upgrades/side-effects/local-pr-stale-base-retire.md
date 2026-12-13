# Retire a stale-base local PR run; owner cancel of one exact run

**Change class:** correction — corrects: observed: PR 4654 started a local verify on base 855a90ab at 16:45:39 Pacific on December 12, then #4653 landed main on 370643e4 and nothing retired the run, whose green the merge hand-off would refuse on the tested-base tree check — surface: LocalVerifyService noteMainHead and the in-flight PR run; POST /local-verify/queue/cancel-run

On each protected-main head change, LocalVerifyService checks the running local PR verify. Only an ordinary local PR run against main qualifies. It reads both base commit trees through the existing commitInfo seam and retires the run only when they differ. After the reads it rechecks the exact in-flight run (not cancelled, not settled, no replacement yet), that live main is still the observed head, and that the lease holder and epoch are unchanged. A result file already on disk, or an operator hold, keeps the run. Retirement writes one replacement entry to queue.json (unmarked, original age and priority, attempts given back, base re-read before start) before SIGTERM to the exact child through the existing cancelInFlight. The cancelled exit is not indexed, and the replacement is queued only in that exit handler, so the two never overlap and peer dispatch cannot take it early. A crash in between restores one ordinary entry and the boot reaper kills the old group by its attempt token. request() treats a waiting replacement as the queued entry: the same head answers already-queued, and a newer head takes its place. The owner cancel route checks the verified operator session before the queue-control gate. It names the run by sha256 of the attempt token (16 hex), never the token, which opens the loopback helper proxy. It refuses main checks, peer and remote runs, stacked, replay and trial runs, stale references and a lost lease. It audits actor owner, the by label, target, attempt and the bounded reason. It never re-queues and touches no GitHub state. GET /local-verify inFlight gains attemptRef, cancelling and replacementQueued. No server.ts change: the session seam is already wired in routes.ts.

Side effects: two git object reads per main advance while a qualifying PR run is in flight; a retired run's spent minutes; one extra queue.json write per retirement. No new config key; no migration.

The replacement returns to normal dispatch after the child exits. It can use a free eligible peer when normal placement selects that peer.

## Seen before

Searched: Git history and source for cancelInFlight('head-moved'), peer-cancel, tested-base-tree-differs and stale-base in src/localVerify.
Found: the merge hand-off tested-base-tree check from #4588 (2026-12-11), and head-moved and peer-cancel cancellation, present on 4dc0b2f0 (2026-12-10).
Differs: those paths cancel on a new PR head, or refuse a stale result after the run has spent its time. None reacted to main moving during a run, and the operator had no supported local cancel.

## Second-pass review

**Reviewer:** One Decision Card

CONCUR on the design and code of caa5708e. The review verified the tree comparison, persistence before signalling, exact-attempt and lease checks, and the verified operator-session boundary. The requested EOF fix and missing specification citation are addressed in the staged follow-up. Runtime screening is pending.
