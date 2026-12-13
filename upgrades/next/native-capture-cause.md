<!-- bump: patch -->
## What Changed
When a same-Mac history capture is read back short, the server log now records why: the reader's exit code, signal and how many bytes came back against how many were expected. The import fails exactly as before.

## What to Tell Your User
Nothing changes for you. If an import of your history ever fails as "empty", the cause can now be found.

## Summary of New Capabilities
No new capability. One diagnostic log line.

## Evidence
Studio main check, 12 Dec 2026 08:31 PT: native-capture-receiver failed its first pass with "The downloaded archive is empty", and the reader's exit and output size were not recorded anywhere, so the cause could not be found.
