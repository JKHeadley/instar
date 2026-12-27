- **Harm:** The service manager can accept a restart even when the server never answers. The watchdog then forgot the earlier failures. With stand-ins for the service manager and health probe, four crash rounds and four unreachable port rounds each erased the count. The control with no repair reached the notice threshold.
- **Smallest change:** Count an accepted reload for a server launcher in the existing counter. Check again on a later failed round, after at least two minutes and before deciding whether another repair is due. Report only the latest port conflict.
- **Left out on purpose:** Repair intervals, planned restarts, held rules, installation behavior and notice wording stay as before. The existing check of the launcher identifies helpers. The existing notice record prevents duplicate delivery.

# Side-Effects Review — Group: a server that stays down through repeated reloads can still be reported

**Version / slug:** `group-count-reloads-before-reporting-an-outage`

**Change class:** correction — corrects: observed: in an isolated reproduction on 26 December 2026, eight accepted reloads of a server that stayed down cleared the failure count before a notice could be sent. — surface: watchdog outage notices.

## Summary of the change

Keep the existing failure count across accepted reloads of server launchers. Recheck it before the repair throttle. Keep only current port evidence.

## Composition

The single member is upgrades/side-effects/count-reloads-before-reporting-an-outage.md, with its plain record upgrades/side-effects/count-reloads-before-reporting-an-outage.eli16.md and its release fragment upgrades/next/count-reloads-before-reporting-an-outage.md.

## Decision-point inventory

An immediate probe after the third reload could report a server that is still starting. A later failed check avoids that. The two no-fix paths still ask when the threshold is reached. Later retries go through the shared check. A refusal preserves the first five fields of the outage record and adds the earliest retry time as a sixth field.

## 1. Over-block

A paused rule suppresses the notice. A helper job sharing a server folder does not earn its own server outage notice.

## 2. Under-block

The identity probe retains its compatibility behavior when a health reply omits the project. A helper whose launcher cannot be distinguished from a server still uses the existing classification.

## 3. Level-of-abstraction fit

Simplest sound route: Both the crash loop and the unreachable port path consult the same counter. This changes only when the existing notice can be sent.

## Framework generality

A service manager can confirm it took a request. Only a later health check can say whether the server is running.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The existing final health check, recorded delivery and recovery notice remain responsible for reporting one outage and one recovery.

## 6. External surfaces

The existing outage and recovery notices can now reach a person after repeated accepted reloads. Their wording is unchanged.

## 7. Multi-machine posture

The watchdog checks local launchers and uses the existing neighbor for notices. A computer on an older version keeps its previous counting behavior.

## 8. Rollback cost

Revert the change and refresh the installed watchdog through the normal updater. The new reader accepts old records. An older reader can treat the optional retry time as part of the neighbor name on an active outage. Preserve pending receipts and let the current watchdog finish recovery before rolling back if possible.

## Conclusion

An accepted reload contributes to the history. A later check decides whether the server is still down. The reproduction used temporary folders and stand-ins. No live outage is counted. The cases exercise the scheduled checks with simulated failures.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A healthy round clears the failure history. A confirmed notice clears the count and leaves the outage record to suppress duplicates.

## Evidence pointers

tests/e2e/fleet-watchdog-outage-notice.test.ts. The reproduction used temporary folders and stand-ins. No live outage is counted. The cases exercise the scheduled checks with simulated failures.

## Seen before

- **Searched:** both accepted reloads, both attempts that find no repair, the healthy branch and the existing notice record.
- **Found:** the outage start survived a reload but the count that made a notice due did not.
- **Changed:** keep the count and check it on a later failure. A crash clears any old port attribution.

## Constitution check

One completed run on 26 December 2026 at 14:13 Pacific checked 113 standards and raised four possible concerns. The check preceded the change to delay retries after a refusal. Both source reviewers examined that addition separately.

- **Rule 57.** The watchdog already uses three failed attempts as its threshold. Accepting a reload says nothing about the health of the server. A server that takes 45 seconds to recover would still look down on an immediate check. Two minutes gives it time to start within the normal five-minute interval between checks. This is a conservative choice. It can delay a warning even when failure is obvious.
- **Rule 61.** Each scheduled check ends independently. Repairs remain limited by the existing half-hour interval and can continue during a sustained outage. The change adds no repair loop. A sent or stored notice stops further outage notices. A refusal delays another attempt for half an hour. An uncertain answer or a missing neighbor can be checked again on the next round.
- **Rule 71.** The reproduction and automated cases use controlled failures. They exercise the watchdog without taking a live server down. No claim about the frequency of real outages or a future observation is part of this correction.
- **Rule 123. Team posture.** The watchdog uses the existing neighboring agent and its configured notification route to reach the person responsible for that agent. The outage and recovery messages carry the existing service information. This change adds no recipient, channel or sharing permission. A paused rule still suppresses the notice.

## Second-pass review

**Reviewer:** Ladder Operations and Safe Build Updates
**Verdict:** PASS on the code at 168b44ad. Both reviewers checked that a refusal preserves the pending receipt and its neighbor, that both readers understand the optional retry time and that the watchdog matches the baseline. The delay covers the outage even when a different neighbor becomes available. These readings cover the code. The execution results are recorded separately.
