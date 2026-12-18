## What Changed

The local verifier now proves, from the exact commits, that a PR tested before a release commit still matches: its merge on live main must differ from its tested merge by exactly the certified release change (`src/localVerify/releaseLocalProof.ts`, run in an isolated scratch folder). After a release commit, GitHub's merge preview can stay stale through every read (as #4756's did through all three), so this credit did not fire and each landing cost the runs in flight a second full run. The proof is used at the merge hand-off and for main credit after the landing, where the tested run's evidence is carried across the release and re-proved at each restart. Anything that does not prove out falls back to a full check.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

## Evidence

On 18 Dec #4750 landed onto a release commit and was credited only by hand, and every landing that day was followed by a release commit. The focused run on the Mini passed unit 3843/3843 in 135 files, integration 85/85 in 11 files and end-to-end 71/71 in 17 files, with type check rc 0, including new tests for the proof, the hand-off, the carried credit and a restart.
