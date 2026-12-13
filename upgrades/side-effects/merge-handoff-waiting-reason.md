# Report why the watcher could not accept a merge handoff

**Change class:** correction — corrects: observed: PR 4634's merge handoff returned only waiting after a passing local verify on December 12 — surface: merge handoff refusal audit

The watcher returns the reason it actually recorded while gathering the requested PR. It no longer reclassifies the PR with fewer checks and loses blockers such as owner review, an unreadable CODEOWNERS decision or release debounce. A refusal from the merge command still travels through the existing outcome path. The change adds no automatic retry or merge authority.

## Seen before

Reviewed the 13:48 handoff and the later manual rule 119 refusal. The handoff returned before invoking the merge command, so the later Constitution counterpart refusal is distinct evidence. The existing code-owner fixture reproduced the generic waiting outcome directly.

## Second-pass review

**Reviewer:** One Decision Card (echo-one-decision-card)

CONCUR on exact tree 5e534ce0 at 13:59 Pacific, handoff b0e11a95-711b-4df5-860d-2a1bbc90bf4e. The watcher carries the actual gather-time refusal for the requested head and preserves all merge decisions.
