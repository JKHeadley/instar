# Side-Effects Review — Mac desktop helper test stand-ins are launched once before the timed calls

**Version / slug:** `mac-helper-fixture-warm`
**Date:** 2026-12-20
**Author:** Echo, Small Failures (on Ladder Operations 46f42214, 496019c9 and ff6d9837)
**Change class:** correction — corrects: observed: the Mac desktop helper stand-in timed out in two tests on two days (desktop-displays 16 December, MacDesktopHostIdentity 20 December), each test's first helper call being the first launch of a freshly written program — surface: two desktop helper test fixtures
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: two test files and one test helper, undone by a revert. Test-only.

- tests/helpers/warmFixtureProgram.ts: warmFixtureProgram(file) runs a freshly written fixture program once with the argument 'fixture-warm' and empty stdin, bounded by waitDeadlineMs(2_000), and ignores the result. It is the pattern main's first-launch-waits change (c994c8711) used for the adapter suite test.
- MacDesktopHostIdentity.test.ts and desktop-displays.test.ts: each stand-in script gains one first line of behaviour, exit 0 on 'fixture-warm', placed BEFORE it logs, reads a grant or touches any folder; each fixture calls warmFixtureProgram right after writing the script. The warm run therefore leaves no trace: the logs, log folders, grants and every assertion are exactly as on main, and a helper the test never runs still has no log.

No deadline is raised, no assertion changes, nothing is retried. If the warm run is slow or fails, the timed call starts cold, as it did before.

**Measured:** (1) Two failures, from the verify records: desktop-displays 'reports the main display as current until another is chosen' (main 528066cf, 16 Dec) and MacDesktopHostIdentity 'keeps a Mac working on its inherited grant until the helper has its own' (#4873 8992f0b9, 20 Dec). Each raised mac-desktop-host-timeout from the helper call's own timer, with the suite's tenfold helper scale (#3440) already in place. (2) In each failing case the first helper call is the first launch of the freshly written stand-in. (3) On the Studio on 20 Dec, three freshly written node programs: first launch 192, 128 and 129 ms, second launch 20, 19 and 20 ms.

**Not known:** which helper call timed out in either failure (the recorded stack ends in the timer callback), and how long that launch took. That the first launch was the slow one is UNPROVEN: it is the hypothesis this change acts on, and a machine stall during a later call would not be helped by it.

**Not in this change:** MacDesktopHostCapture's 19 Dec failure (main 66ef70d6) was not a timeout: its first message was 'SyntaxError: Unexpected end of JSON input' at MacDesktopHostCapture.test.ts:182, where the test waits for the stand-in's .release file to exist and parses it at once. Whether that file can be read before it is completely written is a separate question, investigated on its own.

## Decision-point inventory

None added or changed.

## 1. Over-block

None: no check is added.

## 2. Under-block

A first launch that IS the behaviour under test would be hidden by a warm-up. Neither file tests the first launch: they test grant reading and display listing. MacDesktopHostCapture, which has the case about a helper wait, is not changed.

## 3. Level-of-abstraction fit

The fixtures, where the program is written; the product's helper timer is unchanged.

## 4. Signal vs authority compliance

Test-only.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

One extra spawn per fixture, about 20 to 200 ms on the Studio. The stand-ins' only new behaviour is to exit on an argument the host never sends ('fixture-warm' is not one of MacDesktopHost's commands).

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

None: tests only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the verify records for mac-desktop-host-timeout, main's history of these files, open pull requests touching them
- **Found:** 2 timeouts on 2 days in 157 recorded runs since 8 Dec; the tenfold helper scale (#3440, 18 Nov); the first-launch-waits change (c994c8711, 20 Dec) for three other tests; open #3950 (26 Nov) also edits these fixtures, to move them out of the source tree
- **Differs:** removes the first launch from the timed window instead of lengthening the window

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.
