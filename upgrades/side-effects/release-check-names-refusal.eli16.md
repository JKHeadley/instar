# A Refused Release Check Names the Condition That Failed

**Change class:** correction — corrects: observed: on 20 December a short run (#4885) met a release-only move of main and its refusal was written as the one reason seams-or-record, which covers eight conditions and was read as a lost full pass — surface: one verify log line

## What this is

After a change passes its tests, a new release is often added to the main line before the change lands. The verifier then checks whether the pass still holds with the release. Before it compares anything, it checks that the pass can stand for a full run at all. If not, it refuses, and until now it wrote the same reason for eight different problems. On 20 December a short run, which tests only the files related to the change, was refused this way. Short runs are refused on purpose, but the log could not say so, and the refusal was first read as a lost full run.

## What changes

The log now names the problem that stopped the check, such as "shortRun" or "verifierVersion". Which passes are refused does not change.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the verifier's log since 19 December
- **Found:** 29 passes of this check and one refusal before comparing, the short run on 20 December
- **Differs:** names the reason and keeps the rule

## What to decide

No action is needed from the owner.
