# Side-Effects Review — Two tests no longer depend on what ran just before them

**Version / slug:** `group-shared-folder-repeat`

**Change class:** no-behaviour-change — tests only: one test keeps its records in its own folder, and one waits until a file has content

1. **Harm, and how often:** pull request #5020 lost a full run on 23 December 2026 after 11 minutes, because `telegram-forward-refused-inbound.test.ts` failed when it ran twice on one machine within 15 minutes. It can hit any full run that follows another. `MacDesktopHostCapture.test.ts` needed a second try on 19 and on 23 December.
2. **Smallest change:** a folder of its own for each case of the first test; one longer condition in the second.
3. **Left out:** the reply route and its 15 minute memory, which work as they should; the other tests with a fixed folder, which leave no entry in that memory.

## What this composition holds

Two members in one record, each in one test file. Plain explanation: `upgrades/side-effects/shared-folder-repeat.eli16.md`.

## Summary

Tier 1. The reply route remembers for 15 minutes what it sent, in its state folder, and answers 200 without sending when the same text comes again. The first test always sends the same text, and its state folder was `/tmp/.instar`, shared by all runs of a machine. The second test read a file as soon as it existed, which is a moment before its content is there.

## Decision points

- **Why not a different text in each run:** the folder is the shared thing. With its own folder nothing else in it can reach the test either.
- **Which setting removes it?** None. A revert removes it.

## Side-effects questions

1. **Over-block:** none.
2. **Under-block:** other shared folders in tests stay. Those looked at that use a reply route leave no entry in the memory.
3. **Level of abstraction:** inside the two test files.
4. **Signal vs authority:** none. It decides nothing.
5. **Interactions:** the first test removes each folder after its case.
6. **External surfaces:** none.
7. **Multi-machine posture:** the same on every machine.
8. **Rollback cost:** revert the commit.

## Self-action

unbounded-self-action: closure n/a. The one wait in the second test ends after a second, as before.

## Seen before

- **Searched:** the tests that name a fixed state folder together with a reply or update route, and the log of the test line.
- **Found:** no earlier failure of the first file. For the second, two second tries with the same error.
- **Standard served:** Testing Integrity. A test must give the same answer whatever ran before it.

## Tests

The first file twice in a row: with the shared kind of folder the second run fails exactly as in #5020; with its own folder both runs pass, 5 of 5 each.

## Second-pass review

**Reviewer:** Echo's operations session, not an author. Its reading is recorded with the hand-over.
