# A measured milestone can be checked against its own target

## What Changed

The project response includes a definition hash. The server uses it to look up the step’s target, direction, sample size, age limit and every counter measurement for both review questions.

## What to Tell Your User

A measured milestone can be checked against its own target. Suppose a gate should open faster without missing anyone. An early step may allow more time than the final goal. The reviewer sees exactly how fast that step must be and how many missed entries are allowed.

## Summary of New Capabilities

The metric-reached check binds a project milestone to one measurement and its counter measurements.

## Evidence

Eleven regression cases check the milestone rule, the evidence supplied to the reviewer and the conditions that prevent a ruling. The regression cases take the hash from the response, verify a step distinct from the final goal, reject a wrong hash and recheck the evidence before a final ruling.
