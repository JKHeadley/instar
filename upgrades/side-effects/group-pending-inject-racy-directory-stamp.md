# Side-Effects Review — Group: a pending-inject folder time read in the same clock tick as a change is not trusted

**Version / slug:** `group-pending-inject-racy-directory-stamp`

**Change class:** capability — ladder: not applicable: no config flag, the change only makes the existing per-file check run when a directory time is too recent to prove nothing changed

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| PendingInjectStore's folder stamp carries no revision when the folder's newer time is within 2 seconds of the read, plus one new test | pending-inject-racy-directory-stamp.md | screened on the Mini on main 5ac5911d; the receipt is named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main 5ac5911d (release v1.3.2240), the commit's only parent; neither changed file has moved on main since.
- **Before READY:** the Mini runs the change once, with no retry.

## Self-action
unbounded-self-action: none; none added: the change only decides when an existing per-file status read runs. It starts no loop, timer, retry or write.

## Signal vs authority
No authority added: deliveries and tombstones are decided exactly as before.

## Multi-machine posture
Not a verifier change: PendingInjectStore is server code outside the verifier import graph. Each machine reads its own folder. No paired install.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** upgrades/side-effects for pending-inject reviews
- **Found:** 2026-06-05 (pending-inject-durability, #887) and 2026-12-04 (limit-pending-inject-file-reads, #4238)
- **Differs:** those added the store and the folder-stamp fast path; this one stops trusting the stamp when the folder time is too recent

## Second-pass review

**Reviewer:** Throughput (non-author), 18 Dec 2026, named by the Chief (0c23d2a9). CONCUR 63a01d7d on pis1 4a940fa1.
