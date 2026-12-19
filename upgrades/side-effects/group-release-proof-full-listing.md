# Side-Effects Review — Group: the release proof reads whole tree listings

**Version / slug:** `group-release-proof-full-listing`

**Change class:** correction — corrects: observed: on 18 Dec 2026 #4759's pass (17m42s on the M5) was discarded at 19:26:46 PT with merge-handoff-release-proof reason git-delta-unavailable and gitDetail null, because the scratch Git runner cut the 182,433-character upgrades/ tree listing at 65,536 characters, so the local release proof could never credit a pass across a release — surface: Local Verify release proof (scratch tree listing and its diagnostics)

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Whole tree listings for the release proof, overflow refused, reason logged (Chief de330034) | release-proof-full-listing.md | rp2m on 7ebf6d92: unit 4/4 files, integration 6/6, end-to-end 2/2, type check rc 0 (scr-rp2m-05ecc4b8) |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** screened and issued on main 7ebf6d92 (release v1.3.2237), the code commit's only parent.
- **Before READY:** the Mini focused route ran rp2 05ecc4b8 (tree f24ccd02) once, with no retry. These records are added on top of that commit and change no code or test file.

## Self-action
unbounded-self-action: the collector kills the one git child once when its listing passes the bound; nothing retries (declared in the trace, closure n/a)

## Signal vs authority
No authority added: the proof's rules are unchanged; its input is complete or refused.

## Multi-machine posture
A verifier change: all three files are in the hashed verifier import graph (Scaling 62bd75a7), so it needs the paired installation, the Studio first and then the peers.

## Rollback cost
Revert the commit and install the revert the same paired way. Nothing is stored.

## Seen before

- **Searched:** the Local Verify release-proof and stale-preview records
- **Found:** 2026-12-12 (local-verify-stale-preview-proof); 2026-12-18 (release-local-proof-credit)
- **Differs:** this lets the proof read a listing longer than 64 Ki characters

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. CONCUR (89797c9a / 1dfa7027) after the HOLD on rp1 (3de67cea) was fixed in rp2. Ladder Operations concurred on the screen set.
