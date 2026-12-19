## What Changed

Local Verify credits a passing run across any number of certified release commits, not only one. The run is credited when two conditions hold. Every commit between the tested base and live main must be a certified release. The change must land exactly as tested plus those releases' combined change. A change stacked on another change also keeps its credit when its base has landed and a release has followed. Anything that cannot be proven gets an ordinary new run, as before.

## What to Tell Your User

Passing test runs are no longer thrown away just because more than one automatic release commit landed while they ran.

## Summary of New Capabilities

None to configure. The proof applies wherever a pass across a moved main was already offered for credit.

## Evidence

On the real history of 18 December (v1.3.2239, the #4766 landing, v1.3.2240) the proof credited a change tested on the landing across 1.3.2240. It refused a missing landing, a forged certificate and a wrong parent.
