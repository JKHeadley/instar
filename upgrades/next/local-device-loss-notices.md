# Report lost devices from a Mac

## What Changed

The administrator who owns the agent’s files can report lost devices from Terminal on the Mac that runs the agent. The Mac verifies each change. Your Mac may show “osascript” because Instar uses that macOS tool to request confirmation. Cancel if you did not start the command or the reason differs. The report leaves access unchanged. The administrator can withdraw it and check which computers still need to confirm receipt.

## What to Tell Your User

The administrator who owns the agent’s files can report lost devices from Terminal on the Mac that runs the agent. The Mac verifies each change. Your Mac may show “osascript” because Instar uses that macOS tool to request confirmation. Cancel if you did not start the command or the reason differs. The report leaves access unchanged. The administrator can withdraw it and check which computers still need to confirm receipt.

## Summary of New Capabilities

The device-loss command supports report, status and withdraw.

## Evidence

Eight planned checks use isolated temporary state and simulated delivery. In two checks on December 26, the standalone macOS prompt showed the reporting reason under “osascript”. Cancel returned “refused” both times. The full command, successful authentication and live alert delivery were not tested in those checks. The repair ran on version 1.3.2842. The package targets version 1.3.2838. The cases cover failed file replacement, refusal, repeated reports, withdrawal during a pending prompt, delayed updates, peer acknowledgement and restart. They use no live accounts.
