# Side-Effects Review — Group: a settings read lost only to a slow line uses the last good read (5 min)

**Version / slug:** `group-floor-settings-last-good`

**Change class:** correction — corrects: observed: on 18 Dec the GitHub settings reads failed in 33 slow spells of 68-202 s (30 TLS-handshake timeouts) and each one held the local merge floor as settings-unreadable, 59 min 45 s in all; the single re-read inside the 30 s budget recovered none, and at 18:00:59 PT a rules read that answered in time was dropped because a sibling read was late — surface: Local Verify merge floor (FloorGate settings refresh)

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Last good settings read, and per-read late judgment (Chief 312dc4da) | floor-settings-last-good.md | lg3 on 7ebf6d92: unit 1533/1533, integration 47/47, end-to-end 73/73, pending 0, type check rc 0 (scr-lg3-1974bc02); micro lg3m 96/96, type check rc 0 |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** screened and issued on main 7ebf6d92 (release v1.3.2237), the code commit's only parent.
- **Before READY:** the Mini focused route ran lg3 1974bc02 (tree a46717a1) once, with no retry. These records are added on top of that commit and change no code or test file.

## Self-action
unbounded-self-action: none; none added: the reuse is bounded to 5 minutes from one fully fresh effective read and is audited each time.

## Signal vs authority
No authority added: the floor's rules are unchanged; a transport-only failure uses a bounded last good value.

## Multi-machine posture
Machine-local, in memory; not a hashed verifier root, so an ordinary update.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the merge-floor settings records
- **Found:** 2026-12-11 (floor-settings-say-why); 2026-12-18 (floor-settings-reread, #4758)
- **Differs:** this lets a slow spell use the last good read for at most 5 minutes

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. CONCUR (83a254e1) after the HOLD on lg1 (04af6063) was fixed in lg2. Ladder Operations concurred on each screen set.
