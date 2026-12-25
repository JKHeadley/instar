# A promise restored from another machine is shown once

## What Changed

If one of your machines was once restored from another, the list of promises showed many promises of that machine twice. An exact copy is now shown once. If the two records differ in anything, both stay visible.

## What to Tell Your User

Some promises that were listed twice now appear once, so the number of active promises can go down: verified promises were counted twice. Nothing was deleted.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the real list of 25 December 2026 the change leaves out every exact copy. A few entries still appear twice on the Promises page, because their records differ. The number of pending promises does not change, and every pair sends an action to the same machine as before. One merge of this list takes about five milliseconds more processor time than before (median of repeated runs in memory). Four new cases and one changed old case: an exact copy is shown once, with the row, the age and the mark of the machine that made the promise; a copy that differs in version, status, text or an unknown field stays; a copy stays if its machine published nothing; the counts of the phone follow. Three are planned to fail without the change; two are controls.
