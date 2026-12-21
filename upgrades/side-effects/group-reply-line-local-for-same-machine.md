# Side-Effects Review — Group: the reply line says "local" for a sender on this machine

**Version / slug:** `group-reply-line-local-for-same-machine`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: agent sessions following the reply line under an agent message addressed same-machine handoffs by the full machine id, which the pre-send check's proven-local exemption does not accept, so handoffs that mention a spec were refused (four cases, 18 to 20 Dec) — surface: the reply line says "local" when the sender is on the receiving machine; the pre-send check is unchanged
**Second-pass reviewer:** Ladder Operations (see below)

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/messaging/MessageFormatter.ts, src/commands/server.ts and tests/unit/message-formatter.test.ts | reply-line-local-for-same-machine.md | through Turns; receipt named in the description |

## Self-action
unbounded-self-action: none.

## Multi-machine posture
machine-local BY DESIGN: each machine compares the sender with its own id, the one its router delivers locally.

## Rollback cost
Revert the commit.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
