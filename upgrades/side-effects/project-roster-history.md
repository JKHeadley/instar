# Side-Effects Review — Project roster daily record (increment 2)

**Version / slug:** `project-roster-history`
**Date:** `2026-11-29`
**Author:** `echo (Jobs, Projects and One Source of Truth)`
**Second-pass reviewer:** `fresh no-context reviewer subagent on the exact staged tree (see the PR)`

## Summary of the change

This is increment 2 of `docs/specs/project-roster-shadow-inventory.md` (approved; the owner said yes in topic 147616, message 151132): the daily record.
- `src/core/projectRosterHistory.ts` is the line format and the pure reader. It handles chunking with a manifest digest, picks one winner per UTC date and registry machine, and works out the transitions (appeared, persisted, stopped being seen with a reason, and not re-observed).
- `src/core/projectRosterJournal.ts` is the writer. It writes one run per UTC date, plus at most one retry the same day when the first run was incomplete, and after a restart rebuilds its date marker by reading the whole current file and the newest archive, so a rotation never hides the same day's runs. It records `previousRunDate` and `previousWriteFailed`. The file rotates at 4 MB and keeps 4 archives.
- `src/core/projectRosterLocal.ts` is the one local read, now shared by the route and the writer; the route's behaviour is unchanged.
- `src/core/projectRosterCompare.ts` is the independent cross-check, recorded in each run's `comparator` field.
- `ChiefOfStaffLoop` gets an optional `rosterDaily` dependency (`due()` and `record()`). At the end of a tick, on the holder while the operator lease is live, it asks `due()`. When a run is due, it waits until the tick's last write is durable (with no sequence to wait on, it skips), then re-checks the switch, the lease holder and the operator lease, and only then records. It never fails the tick.
- The new route `GET /projects/roster-inventory/history` takes `scope=local` or `scope=pool`.
- `scripts/project-roster-compare.mjs` prints each run's cross-check verdict.
- The config key `chiefOfStaff.rosterInventoryJournal` (default `false`) is added to the Chief of Staff add-missing migration and the config type. The awareness entry is extended.

Tier 1 (signal only, off by default, revertible): 8 source files, 5 test files.

## Decision-point inventory

- daily-record switch — add — `chiefOfStaff.rosterInventoryJournal`, off by default and read live; deterministic.
- winner per date and registry machine — add — a pure, enumerable order (complete first, then newest `writtenAt` and sequence, then writer id); gates nothing.

## 1. Over-block
Nothing is blocked. With the switch off, nothing is written.

## 2. Under-block
The history is local to the machine whose registry it read. A machine that does not answer is named `unavailable` in the pool read, and its history is never treated as empty. Every machine with an address is still asked, because the pool registry's `online` flag only means a heartbeat arrived recently since this server started, and it is false for live machines right after a restart. When a machine that did not answer, or has no address, also shows no recent heartbeat, its reason is `offline` or `offline-no-address`. `complete` stays false. `completeExceptOffline` is true when every gap is such a machine, so a retired machine's gap can be told apart without its history ever being read as empty.

## 3. Level-of-abstraction fit
The record is a local JSONL file beside the registry. Nothing is written into `chief-of-staff-record`, so a peer on an older build never sees an unknown record type.

## 4. Signal vs authority compliance
It is signal only. It opens no card, sends no alert and changes nothing, and `authority: "none"` is on every read.

## 4b. Judgment-point check
No competing-signals decision point.

## 5. Interactions
The route's local read moved, unchanged, into `readLocalRosterInventory`, which both callers use. The tick hook runs after `last-tick` and is awaited after its durability, and the run itself is synchronous. The spec names the switch in "the loop's config getter". Here it is read live from `liveConfig` by the writer instead, which keeps the loop's numeric config untouched; the behaviour is the same, read live.

## 6. External surfaces
There is one new master-bearer GET route, one new local state file (`.instar/state/project-roster-inventory.jsonl`, plus rotated archives) and one script. There is no user-visible change while the switch is off.

## 7. Multi-machine posture (Cross-Machine Coherence)
The record is proxied-on-read. Each machine writes only about its own registry, and only as the lease holder. `scope=pool` fetches each peer's `scope=local` with the master bearer, a 3-second timeout and a 12-per-minute limit. A registered machine with no usable address is named `no-address`, or `offline-no-address` when it also shows no recent heartbeat. A peer that could not be reached and shows no recent heartbeat is named `offline`; one that answered with an error is named by its answer (`http-<status>`, `starting`, `malformed`), except a Cloudflare tunnel's own 520-530 page, which counts as unreachable; and an address the credential guard refuses is `url-refused` and never receives the master key. `completeExceptOffline` is true only when every gap is `offline` or `offline-no-address` and nothing else is wrong. A rotation during the local read is retried once; a second rotation marks that machine `rotating` and the answer incomplete. A resolver failure, a peer's unreadable files, or two sources for one registry machine each make the answer `complete: false`. **Status surfaces:** none changed.

## 8. Rollback cost
Revert the commit, or leave the switch off. An existing history file is inert.

## Known test gaps
- No test drives the pool read against a real answering peer, because `poolPeerFetch` refuses loopback ropes. The unavailable-peer path is covered over HTTP.
- No test covers the 64 MB journal read ceiling (CMT-2420 owns bounding that stream).

## Accepted residuals (review rounds 1 and 2)
- **Two sources for one registry machine.** In the pool read, such sources are reported (`duplicateRegistryMachines`, `complete: false`), not merged under the winner rule. Each machine writes only about its own registry, so this needs a copied file to happen at all.
- **A crash after a zero-byte failed append.** It leaves nothing on disk, so `previousWriteFailed` is not recovered after a restart. A partial append is recovered, because a torn line or an incomplete newest run sets it.
- **A single run larger than 4 MB.** It is still written whole into an empty file. Echo's runs are about 4.5 KB.
- **The local read is unsigned.** The cross-check and the script catch a wrong join or a damaged write, not deliberate editing of this machine's own file.
- **Behaviour change in the extracted local read.** A roster accessor that throws is now reported as `roster: failed`. Before, the exception reached the route's error handling. This is the safer side.
- **A project moved into a two-project conflict at another key.** The daily row keeps project ids, not each project's registry topic, so this reads as `none-seen` rather than `re-linked`. The reason is advisory, and "none seen" is the honest fallback the spec names.

## Same-day retry after an incomplete run (spec amended in this PR)
The writer allows one retry the same day when the first run was incomplete, so at most two usable (fully written) runs per date, and none after a complete one. A torn write does not count, and the reader ignores it. After a restart, runs are counted from the current file and the newest archive, so a rotation cannot reopen a day. Without it, a passing problem in the first tick of a day would use the day up and slow the three-complete-runs graduation. The reader is unchanged: its winner rule already picks a complete run over an incomplete one for the same date. This came from the fresh no-context reviewer's should-fix on PR 4112. The Chief of Staff asked for that should-fix to land before merge. The spec's "Who writes, and when" paragraph is amended in this same PR, so the spec and the code agree.

The follow-up commit documents the existing unreadable-file count in the snapshot reader. It changes no runtime behavior. All five silent-fallback rule checks passed at the existing limit.
