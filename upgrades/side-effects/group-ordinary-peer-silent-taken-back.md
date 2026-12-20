# Side-Effects Review — Group: an accepted ordinary PR on a silent peer is taken back

**Version / slug:** `group-ordinary-peer-silent-taken-back`

**Change class:** correction — corrects: observed: an accepted ordinary PR on a peer that went away (an M5 outage) waited out the 60-minute run bound before running anywhere else — surface: Local Verify takes such an attempt back after 10 continuous minutes of failed polls when the travel fallback is explicitly on for that peer, and runs it on the coordinator

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/localVerify/peer.ts adds PEER_LIMITS.ordinarySilentMs (10 min); src/localVerify/LocalVerifyService.ts, in the coordinator's result poll, takes back an accepted ordinary PR whose peer has failed every result poll for ordinarySilentMs without a break, only when the routine dispatch policy is on, prefers that peer and sets reserveOrdinaryForPreferredPeer to false explicitly, after a lease re-read at the same epoch: the retirement is saved first (a failed save keeps the marker and attempts and falls through to the existing run bound), then abandonRemote with cancel; any real answer or the accept resets the silence run; tests/unit/localVerify/peerWorksThroughRestart.test.ts adds thirteen cases; the design is converged in docs/specs/local-verify-ordinary-peer-silent-takeback.md | ordinary-peer-silent-taken-back.md | the touched test and the importers of the two src files through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review (Ladder Operations), then a focused screen.

## Self-action
unbounded-self-action: none; a take-back happens at most once per attempt, and remote attempts are then spent, so the PR never goes back to a peer.

## Signal vs authority
The take-back is a dispatch decision. Authority comes from the coordinator agent's explicit reservation-off setting for that peer; the silence run is the evidence; the breaker plays no part.

## Multi-machine posture
Coordinator only, as every result poll is.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** result poll, main-peer-silent, breaker, run bound
- **Found:** on 19 Dec 2026 an M5 outage held an accepted ordinary PR close to an hour; main checks are taken back after 5 min, ordinary PRs wait 60 min
- **Differs:** ordinary PRs are taken back after 10 continuous minutes, only in explicitly confirmed travel fallback

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. After held rounds on lr1 and lr3 (ce484860: an open breaker is not the travel fallback, and an epoch fence and continuous failed polls were missing; 9e8d2f0f: the failed save came after the release), they passed lr3 13caa4f1 (3f61b729) and its delta lr3c 580c2c0d, then kept the declared Tier 2 and asked for a converged design document covering late results, duplicate work and the lease and persistence boundaries (09e8366b, f4813e77). On lr3e c66d8db8 they passed the source and the full design, maturation plan included (e9f112bf): they checked the restore guard, the same-epoch check, saving before cancellation, rollback and the run bound, the answer resets and late-result exclusion, and a clean merge a7d28ed2 on 7b7cc6c4. Their one hold was a sentence in the plain spec that reversed section D on duplicate work, corrected here with their wording. Their stated limits: inspection only; the restore guard has no direct test and should be exercised in the throwaway pair; the full verification run is still required.
