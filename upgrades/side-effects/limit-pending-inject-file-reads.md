# Side-effects review for pending-inject file reads

**Change class:** `Change class: correction — corrects: observed: a one-session compaction check scans every pending-inject record, and directory changes reopen unchanged tombstones — surface: server responsiveness during compaction recovery and message delivery`

The compaction check uses the writer's existing filename mapping. It verifies the embedded session name to guard against normalized names that collide and applies the old record validity and replay flags. The readiness gate still independently checks the session before delivery. Startup recovery still enumerates its saved records.

A process keeps a metadata stamp only for contents it has already verified. A directory revision still triggers metadata checks across the current tombstone set. The projector rereads and, when needed, repairs files whose evidence changed. Local record, clear and repair operations leave the earlier directory revision in force so a concurrent replacement is checked on the next pass. A new directory identity requires full verification. The store uses owner-only mode 0600 and atomic replacement even when an ordinary record normalizes to a tombstone filename or its case-folded alias. A separate external in-place edit that leaves the directory revision unchanged is checked on the next directory revision or process start. The existing projector owns these files.

The delivery ledger and downgrade floor still control rollback. The existing startup sweep removes aged files, and this change adds no new deletion path. It leaves the storage format, settings and ordinary record permissions intact. Reverting the code restores the previous lookup and read behavior with the same data.

## Review and verification

Tier 2 correction. The lifecycle and downgrade floors remain in their existing scope. Independent review found races in directory revision adoption, nonregular keyed reads, and reserved filename aliases. R5 addresses those cases. The independently reproduced runtime and test tree is `43d1c59241efa08ebd4095c5e61c7deccb837345` on protected base `75609dcd76d7ee8a05e8a37b852fde3f361a885f`. The amended specification and convergence report were reviewed separately. This is the first publication precheck for R5.

Focused verification on an isolated Mac Mini checkout passed 52 unit, three integration and two production-construction lifecycle tests. That lifecycle fixture exercises the disk state across restart using production dependency construction. The focused receipt SHA-256 is `864da570afa749ef9a3772d6407fd1beecb62ac14807cc09af5348e426f21f63`.

Four alternating Mini fixture pairs each refreshed 2,800 unchanged tombstones after an unrelated directory addition. The signed build opened 2,800 tombstones per pass. The candidate opened zero tombstones and issued 2,800 `lstatSync` checks per pass. Median elapsed pass time was 38.23 ms on the signed build and 10.50 ms on the candidate. The fixture receipt SHA-256 is `0aa7b811f47c046c6cdbae3ba6b0ceb16446e6897867cbcdacf842b1687115f8`. Those counts and timings describe the synthetic pass. The live Studio toggle had no observed staged fallback baseline, and the protected verifier remains the release gate.


## Second-pass review

**Reviewer:** Echo (Increasing Throughput)

Concurred on the exact R5 source and tests, the reviewed specification and the scoped Mini verification and benchmark evidence.
