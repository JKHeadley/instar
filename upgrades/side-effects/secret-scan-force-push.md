# Secret Scan force-push handling

Fast-forward push and pull-request history keep the existing range. On a push with unknown or divergent ancestry, the scanner reads all history reachable from the exact head and checks every current file whose path the scanner normally skips. A range, enumeration or scanner failure still blocks the check. Rotation guidance requires the specific finding exit code. A broader fallback scan can take longer and can report older findings.

The workflow keeps exception validation, redaction, default-path coverage, and the pinned scanner. Tests use disposable local Git objects and synthetic scanner exit codes.

Supplemental scanning applies to the head tree. Historical versions of paths excluded by Gitleaks remain outside supplemental coverage.

**Change class:** correction — corrects: observed: a missing previous main commit prevents the history scan from completing — surface: secret scan results after a force push

## Seen before

- **Searched:** I checked the history of the Secret Scan workflow and its allowlist checker for force pushes, missing base commits and scan ranges. I also read the earlier review for #3619.
- **Found:** On 2026-11-21, #3619 (d030c0a2d7) introduced the scan and documented that it fails when a force push leaves the previous commit unavailable.
- **Differs:** When a main push has no usable ancestor, the workflow scans the history reachable from the new commit and checks the relevant files in its current tree. A scanner error still blocks the check. Only a reported finding triggers credential rotation advice.

Both full trees and changed-file lists can exceed the default 1 MiB buffer. The checker now reads Git output in chunks, retains complete matching names and waits for successful completion before returning them. An incomplete path, unreadable UTF-8 or Git failure stops the check. The regression covers 6,501 names, including a newline and a non-ASCII character.
