# Side-Effects Review — Group: one release-equal proof across any number of certified releases

**Version / slug:** `group-local-verify-release-chain-proof`

**Change class:** capability — ladder: not applicable: no config flag, and the proof is used only where a pass across a moved main is already offered for credit (one certified release today), and every case it cannot prove falls back to the existing ordinary run

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The release-equal proof now walks any number of certified release commits (bounded at 12 steps), and a stacked change whose base just landed and was released can cross that release | local-verify-release-chain-proof.md | screened on the Mini on main 5ac5911d (focused route, chain2m); the receipt is named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main 5ac5911d (release v1.3.2240), the commit's only parent.
- **Order:** lands after #4768 and its paired install, as the Chief ordered.
- **Before READY:** the Mini focused route runs the change once, with no retry. These records change no code or test file.

## Self-action
unbounded-self-action: none; none added: the installed self-action check finds no self-action emit in the added src lines. The proof only reads Git history and receipts, and every case it cannot prove falls back to the ordinary run.

## Signal vs authority
No new authority: credit is still given only where a pass across a moved main was already offered; the change widens what can be proven, not who decides.

## Multi-machine posture
Verifier change: it needs a paired install, the Studio first, then the peers.

## Rollback cost
Revert the commit with a paired install. There is no state or config to undo.

## Seen before

- **Searched:** upgrades/side-effects for release proof, release-carried credit and stacked start reviews
- **Found:** 2026-12-18 (release-local-proof-credit), 2026-12-18 (release-proof-full-listing) and 2026-12-11 (local-verify-stacked-start)
- **Differs:** those made one release provable and let a dependent start on its base; this one makes any number of certified releases provable with the same rule

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. CONCUR e555edd9 on chain2 2ddc1bb5.
