# Merge handoff reports unhealthy main separately

**Change class:** correction — corrects: observed: PR 4623 recorded merge-handoff-stale-base at 11:56 Pacific on December 12 even though its tested base matched main — surface: Local Verify merge-handoff audit

The coordinator emits merge-handoff-main-unhealthy when protected main still equals the tested base and its health prevents a handoff. The event includes the health state. An unreadable or moved base still uses the existing refusal. No result becomes eligible for merge through this change. Both refusals keep the fresh verification request. The unhealthy path reads protected main before naming the reason, so those reads can delay the request.

## Seen before

Searched Git history for merge-handoff-stale-base and the current-base proof, and inspected the PR 4623 incident record. The existing proof distinguishes equal trees and changed bases for merge eligibility. It grouped its early health refusal with failed base proof in the audit.

## Second-pass review

**Reviewer:** One Decision Card (echo-one-decision-card)

CONCUR on tree 846d5d64 at 12:02 Pacific, handoff 7024166a-e4da-43c9-b827-e43138181f88. The reviewer verified that unhealthy main still cannot enter the merge path, both refusals still request a fresh run, and two matching protected reads support the new event. The additional reads on unhealthy main are an accepted cost.
