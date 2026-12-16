# Report uncertain local test status in restart advice

**Change class:** correction — corrects: observed: the session restart refusal reported idle when a dangling link still occupied the local run record name — surface: session server restart advice

## Decision-point inventory

After a missing-file error, the reader already lists the local verification directory. Only a successful listing without the record name establishes idle. A listed name with no readable target means unknown. A valid record still means a run is in flight.

## 1. Over-block

A record created between the read and listing can produce cautious advice. The session already refuses its own server restart in all three states.

## 2. Under-block

The advisory snapshot can become stale immediately. The refusal still directs the session to the test-line owner for a gap.

## 3. Level-of-abstraction fit

SessionServerGuard interprets the existing directory listing. The verifier and its record format stay unchanged.

## 4. Signal vs authority compliance

The status informs the message only. It grants no permission to restart or schedule work.

## 5. Interactions

The CLI renders the existing unknown-state text. The unit test checks both the refusal and the instruction to treat the run as active.

## 6. External surfaces

No new commands, configuration, network calls or files are introduced at runtime.

## 7. Multi-machine posture

The advice describes only this machine. It makes no claim about remote workers.

## 8. Rollback cost

Reverting the reader and test restores the prior wording without a migration.

## Seen before

- **Searched:** The restart hint introduced in PR 4705 and its server command tests.
- **Found:** none found for a dangling link (searched 15 Dec 2026); the tests distinguish empty folders and unreadable records but omitted a missing link target.
- **Differs:** The listing now distinguishes a missing entry from an entry whose target is missing.

## Self-action

The same read and directory listing run once. No retries or writes are added.

## Second-pass review

**Reviewer:** Small Failures, non-author, static review.

The reviewer concurred on patch 51bcf5b4 in message ba28eb08. The review covered the missing target, absent entry, unreadable folder, concurrent changes and unchanged refusal.
