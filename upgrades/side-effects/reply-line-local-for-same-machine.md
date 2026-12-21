# Side-Effects Review — the reply line says "local" for a sender on this machine

**Version / slug:** `reply-line-local-for-same-machine`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: agent sessions following the reply line under an agent message addressed same-machine handoffs by the full machine id, which the pre-send check's proven-local exemption does not accept, so handoffs that mention a spec were refused (four cases, 18 to 20 Dec) — surface: the reply line says "local" when the sender is on the receiving machine; the pre-send check is unchanged
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: about fifteen lines in `src/messaging/MessageFormatter.ts` and `src/commands/server.ts`, undone by a revert.

Every agent message delivered into a session ends with a reply line. For a message from another session of the same agent it named the sender's full machine id. The pre-send check (`convergence-check.sh`, SPEC_REVIEW_LINK) exempts agent handoffs only in its proven-local form, addressed `"machine":"local"`, so a session that followed the reply line was refused whenever the handoff mentioned a spec.

The formatter now takes this machine's id. The server passes the same `machineId` binding it gives the message router as `localMachine` (the identity's id, else the hostname). When a same-agent sender's machine equals it, the reply line says `with to.machine "local"`. Any other sender, or no known local id, keeps the full id as before. The pre-send check is not changed: its exemption still accepts only "local".

An earlier draft widened the check to accept this machine's id read from the project's identity file. Operations held it: the file the check reads and the id the receiving router uses need not agree (another project directory, a stale file, no coordinator). This version needs no such binding, because the reply line is produced by the receiving server from the router's own value.

**Observed:** four refusals of agent handoffs (two on 2026-12-18 in a maturation build, one on 2026-12-20 from Needs-You, one on 2026-12-20 from Small Failures).

## Decision-point inventory

- **Reply-line destination** — invariant: "local" exactly when the sender's machine equals the id the router delivers locally; otherwise the sender's id, as before. No gate is added or changed.

## 1. Over-block

None: nothing is refused that was allowed.

## 2. Under-block

None: the pre-send check is unchanged.

## 3. Level-of-abstraction fit

The reply line is written where the receiving machine is known, from the router's own binding.

## 4. Signal vs authority compliance

The reply line is guidance text; it holds no authority.

## 5. Interactions

- **Message router:** "local" resolves to this machine on send; same-machine delivery is unchanged.
- **Other formatter users:** every other construction passes no id and keeps today's text.
- **Cross-machine senders:** keep their full id.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local BY DESIGN: each machine compares the sender with its own id, the one its router delivers locally; a sender on another machine still gets that machine's id.

## Self-action

unbounded-self-action: none.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the CMT-5202 cases; the reply line's history in `MessageFormatter.ts`
- **Found:** the line was made to name `to.machine` because the route refuses a send without it
- **Differs:** that change named the full id also for a same-machine sender, which the check's exemption does not accept

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
