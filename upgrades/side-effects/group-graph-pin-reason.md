# Side-Effects Review — Group: a refused pin request names the failing step

**Version / slug:** `group-graph-pin-reason`

**Change class:** correction — corrects: observed: since 2026-12-17 one of five paired machines has refused the signed conversation list, 1339 times in the Studio's log of 2026-12-23, and its own log names only the general code graph-peer-request-failed — surface: the refusal line in the server log

1. **Harm:** one of five machines has refused the signed conversation list since 17 December (1339 refusals in the Studio's log of 23 December). Its log gives only a general code, so the fault cannot be repaired.
2. **Smallest change:** the pin request names its failing step and the kind of error, as one fixed word in the log line that already exists.
3. **Left out:** the repair itself, because the cause is not known yet; the reason in the answer to the other machine; the same step names for the other request types.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A pin request refused by an unexpected error names its step and the kind of error in the log | group-graph-pin-reason.md | upgrades/side-effects/graph-pin-reason.eli16.md |

This group has one member. It names its reviewer and records its decision points and rollback.

## Summary

Tier 1: about 20 lines in one source file and one end-to-end test file. The pin request's five steps move into one method, in the same order. A revert undoes it; nothing is saved.

## Decision points

- **Base:** 003fec91. It joins cleanly with #5008, which changes other lines of the same file.
- **Why steps and not only the kind:** a token that cannot be decrypted is a plain error without a code. The kind alone would say "error".
- **What may be logged:** the step, and the error code or class name if it is one plain word of at most 41 characters; otherwise "unknown". Never the text.
- **Which setting removes it?** None.

- **Constitution check: not checked.** The tool declined the input, because its secret detector matches existing code names such as `EncryptedSecretPayload`. No secret is in the change. The reviewer judges the rules by reading.

## Side-effects questions

1. **Over-block:** none. The same requests are accepted and refused as before.
2. **Under-block:** an error before or after the five steps shows only its kind.
3. **Level of abstraction:** the name is given where the step runs; the existing log line prints it.
4. **Signal vs authority:** a log word only. No decision reads it.
5. **Interactions:** each different line is logged once per start, at most 64, as before. A search for graph-peer-request-failed now finds only errors outside the five steps; no code or document searched for it.
6. **External surfaces:** the answer to the other machine is unchanged. The route still takes no token, and a caller cannot choose the word: steps are fixed, and the kind comes from the error.
7. **Multi-machine posture:** machine-local by design. The refusing machine writes the reason in its own log.
8. **Rollback cost:** revert the commit.

## Self-action

unbounded-self-action: closure n/a. Nothing repeats that did not repeat before.

## Seen before

- **Searched:** the general code and the log line in the source, tests and docs, and open pull requests on the same file (2026-12-23).
- **Found:** #5008 limits the repeated warning on the asking machine. It does not name the cause.
- **Differs:** this is the refusing machine's own log line.

## Tests

`tests/e2e/conversation-graph-refusal-reason-alive.test.ts`, 4 tests. The real object answers over real HTTP. The failing step is put in by hand; no second machine is paired.

## Second-pass review

**Reviewer:** Echo's session for jobs and projects, not the author. Its verdict on the frozen package is given with the hand-in.
