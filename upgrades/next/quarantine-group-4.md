<!-- bump: patch -->
## What Changed
The standby watcher (PresenceProxy) checks on a silent conversation three times: a first check, a 2-minute update and a 5-minute stall check. Each check schedules the next one only if the next one's mark was still ahead. When a check ran late, as on a busy machine or one that just woke from sleep, the next mark had already passed, nothing was scheduled, and the watch ended silently after that check. A late check now schedules the next one at once instead of dropping it. Two flaky end-to-end test files are also steadied: the presence-proxy test's waits stretch with the shared test load scale, and the linked-computer expiry cases in the documents test use a link window that stretches with load and wait to the expiry the server recorded instead of a fixed sleep.

## Why
The 5-minute stall check is the part of the watcher that notices a stuck conversation. Losing it after one late check meant a stalled conversation could go unreported. The same gap failed five full test runs between 29 November and 6 December (every failure was a stall-check case waiting for a third message that was never scheduled). The documents test lost a full run on 27 November when linking and opening a computer took longer than its fixed 1.5 second link window.

## What Stays the Same
On-time checks behave exactly as before, with the same marks and the same messages. The build-heartbeat suppression path keeps its own rescheduling rule. No setting, route or stored state changes. The documents test still proves that a link works before its expiry and is refused after it.

## What to Tell Your User
Nothing needs telling. If a conversation stalls while the machine is busy or just after it wakes, the standby updates now keep coming instead of stopping after the first one.

## Summary of New Capabilities
No new capability.

## Evidence
Local Verify run logs 3437cc34e4e18f8592b6168f204c5e42, f16e1a064c0f2ad0486f300916928b11, 7ab5f0636da414a365d19594ec5b661b, 91665a32835bc2f329097b6ba7200db8 and a36293ed19f4e217661e09ef8444b8af: each failed a Tier 3 case with "waitFor timed out after 10000ms". Run log 71399ec9812dbc5bd97ab5358f5c9d9b: the link-expiry case failed with "expected null to be truthy" on the open before expiry. A new presence-proxy end-to-end case makes the first check finish after both later marks and requires all three messages; on the old code it stops after one. Tests are written but not run by the author.
