<!-- bump: patch -->

## What Changed

The stop check's shadow record now keeps the id of the stop event it observed, so each record can be matched to exactly one stop-gate event. Before this change, the route gave each stop event a plain random id, and the stop check put it in a field that accepts only router-style ids beginning `d-` or `b-`. The record writer therefore dropped it silently on every stop-check record since the shadow went in. The id now travels in its own field. The writer accepts it only on stop-check records, and only as an exact lowercase version-4 random id. It stores it only in the record's private, machine-local block, which is never served locally, to other machines, or after a rollback. Stop-check records are copied through a bounded, hook-free copy before saving, so the stored id is the only one in the record, and a producer-side shape check bounds that copy. Nothing about the stop decision, the Jev answer, settling, metrics or any other decision point changes.

## What to Tell Your User

Nothing changes for them. Records of the stop check's practice answers can now be matched to the stop they were about, which lets those answers be graded.

## Summary of New Capabilities

None. This repairs a link that was meant to be recorded.

## Evidence

A read-only join of existing stop-check records to their stop events found the id missing on every record. Source tracing showed the route mints a bare UUID, the shadow forwards it, and the `d-`/`b-` validator drops it. Tests now cover the path from the stop check through the real writer to the exact StopGateDb event (unit, plus the real route with the real writer); the four real Jev answer forms and a failed incumbent; a refusal list of malformed and wrong-place ids; caller spoofs at the top level, in the private block, nested and in aliases; non-object private blocks; getters, toJSON, Proxy, cycles and every work bound; oversized records; `__proto__` keys; the existing `d-`/`b-` paths; the peer projection; and inherited prototype hooks in an isolated child process.
