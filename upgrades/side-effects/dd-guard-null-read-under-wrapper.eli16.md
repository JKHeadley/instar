# The safety check stops blocking a harmless disk-speed test (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 the dangerous-command guard refused, as catastrophic, a Disk Steward read-only timing probe that ran dd under perl's alarm wrapper and wrote only to /dev/null, because the perl word made the command text a hand-off and the hand-off fallback matched the plain dd rule pattern — surface: src/core/dangerousCommandAnchor.ts and src/templates/hooks/dangerous-command-guard.sh, is_real() hand-off fallback for the dd rule

Agents have a safety check that refuses commands able to wipe a disk. One such tool, dd, can also be used harmlessly: read a file and throw the data away, to see how fast a disk is. When that harmless read was wrapped in a timer so it could not hang, the check could no longer tell it apart from a dangerous write and refused it outright. Now the check lets it through, but only when it can prove from the command itself that every use of the tool throws its data away and nothing writes to a file or a disk. Anything it cannot prove stays refused, exactly as before.

## Seen before

- **Searched:** earlier safety-check changes and open work on the same code.
- **Found:** none found for this hand-off (searched 15 Dec 2026); earlier work made the check look at the real command and target.
- **Differs:** this is the first narrow exception for a wrapped read.
