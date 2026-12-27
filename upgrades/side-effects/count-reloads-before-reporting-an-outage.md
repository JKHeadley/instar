# A server that stays down through repeated reloads can still be reported: side effects

**Change class:** correction — corrects: observed: in an isolated reproduction on 26 December 2026, eight accepted reloads of a server that stayed down cleared the failure count before a notice could be sent. — surface: watchdog outage notices.

Tier 1. Runtime file: src/templates/scripts/instar-watchdog.sh, scripts/blocking-decision-surfaces-baseline.json. Test file: tests/e2e/fleet-watchdog-outage-notice.test.ts.

- **Harm removed.** The service manager can accept a restart even when the server never answers. The watchdog then forgot the earlier failures. With stand-ins for the service manager and health probe, four crash rounds and four unreachable port rounds each erased the count. The control with no repair reached the notice threshold.
- **Smallest change.** Count an accepted reload for a server launcher in the existing counter. Check again on a later failed round, after at least two minutes and before deciding whether another repair is due. Report only the latest port conflict.
- **Left out on purpose.** Repair intervals, planned restarts, held rules, installation behavior and notice wording stay as before. The existing check of the launcher identifies helpers. The existing notice record prevents duplicate delivery.
- **Over-block and under-block.** This change covers failures followed by repeated accepted reloads. A launcher that is not loaded at all still follows its own reload path without a count. This does not cover every outage.
- **Failure.** If a notice cannot be confirmed, the count remains for a later attempt. A refusal delays the entire outage notice for half an hour, even if a different neighbor becomes available. Temporary responses such as HTTP 429, 500 and 503 count as refusals too. No response leaves delivery uncertain. An earlier pending receipt still allows a recovery notice.
- **Does the server wait?** The launcher checks every 300 seconds. The two-minute grace period protects a server that is still starting. A new repair still waits for the existing thirty-minute interval.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The watchdog checks local launchers and uses the existing neighbor for notices. A computer on an older version keeps its previous counting behavior.
- **External surfaces.** The existing outage and recovery notices can now reach a person after repeated accepted reloads. Their wording is unchanged.
- **Rollback.** Revert the change and refresh the installed watchdog through the normal updater. The new reader accepts old records. An older reader can treat the optional retry time as part of the neighbor name on an active outage. Preserve pending receipts and let the current watchdog finish recovery before rolling back if possible.
- LIVE: on with the installation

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

## Framework generality

A service manager can confirm it took a request. Only a later health check can say whether the server is running.
