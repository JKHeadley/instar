<!-- bump: patch -->
## What Changed

The dangerous-command guard no longer refuses one exact cleanup delete as a whole-disk delete just because a later, separate command on the same line runs text (awk, an interpreter, a shell). The delete must come first on the line and name one literal absolute folder strictly below the root, every top-level folder, every home and every volume. That check ignores letter case, because macOS disks usually do. Everything after it on the line is checked exactly as before. Every other refusal is unchanged, including quoted text naming the root delete on a line that also runs an interpreter.

## What to Tell Your User

- **Safer cleanups**: "A planned cleanup of one specific cache folder is no longer blocked by mistake when I check the result on the same line. Anything that could touch a whole disk, home or drive is still refused."

## Summary of New Capabilities

None.

## Evidence

Reproduced on 16 Dec 2026 with the saved Disk Steward command of 15 Dec 2026. It is one exact delete of a cache folder under the home, followed on the same line by ls, df piped to awk, and launchctl piped to grep, and it was run through the guard script directly, as an argument and as a tool-input record. Before, the guard on main 64311b97 refused it as a catastrophic root delete. After, the patched guard allows it (exit 0). The saved second example (quoted text naming the root delete, written to a file, on a line that runs a python heredoc) is refused before and after. The shared case tables (228 cases: always refused, refused at level 1, now allowed; single-line cases also run as tool-input records) give 0 mismatches against the patched template guard.
