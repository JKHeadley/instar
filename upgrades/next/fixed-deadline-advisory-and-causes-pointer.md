<!-- bump: patch -->
## What Changed

Two small fixes for failures that cost a full re-run.

The test-wait check (tests/unit/test-fixed-wait-ratchet.test.ts) already stops new fixed sleeps in tests. It now also counts fixed real-time deadlines, and reports them without failing:
- a literal time limit on a child process;
- a literal default time limit in a test helper;
- a literal bound on a measured elapsed time;
- vi.waitFor relying on its 1-second default.

A baseline generated from main lists today's 829 such lines in 334 files. A file that adds new ones is named in the test's output. A limit that scales with load (waitDeadlineMs), a named margin, or an explicit waitFor timeout is not counted. Three failures in recent group runs (#4727 twice, #4732) had this shape.

When a lane report shows a file-level failure whose cause the lane reporter saw, the failure summary withholds that cause and says where to read it. It used to point at the raw report copy, which never holds the cause. It now says that the matching causes file holds the reporter's bounded, unmasked line, if the run kept it. A red run now tries to keep that file beside the raw report copies. It does so only after every report and summary, at most 64 KB each and within the same 24 MB total. A missing, oversized or unwritable causes file is simply left out.

## What to Tell Your User

Nothing changes for users. Tests that would fail on a busy machine because of a fixed time limit are now flagged as they are added. A failed run's note now says honestly where its hidden cause may be found.

## Summary of New Capabilities

None for agents. The fixed-wait check prints an advisory list of new fixed deadlines, and a red run's kept report folder may hold `<lane>.errors.json.causes.json`.

## Evidence

tests/unit/test-fixed-wait-ratchet.test.ts gains three cases:
- the #4727 and #4732 original lines are counted and their fixes on main are not;
- non-deadlines are skipped (a constant checked against a number, no child process, under the 50 ms floor, the shared load-scaled waitFor, comments, the `fixed-deadline-ok:` marker);
- the advisory baseline comparison, which never fails.

tests/unit/localVerify/orchestrator.test.ts:
- a message-less file failure with a matching causes file keeps the exact lane copy and the solo copy, and the failure evidence carries the pointer but never the cause;
- missing, oversized and unwritable causes files are left out without losing the raw reports or changing the verdict.

tests/unit/localVerify/oversizeReportSummary.test.ts:
- causes files come after every report and summary, private and write-once;
- a full total keeps the report and leaves out the causes file without reading it;
- the 64 KB ceiling and partial room are enforced;
- missing and not-regular files are skipped;
- a write fault on one is isolated, with its bytes counted.

tests/unit/localVerify/failureEvidence.test.ts: the withheld-cause text names the causes file conditionally and no longer says the raw report copy has it.
