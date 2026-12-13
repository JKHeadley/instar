# Side effects of durable Local Verify waiting entries

**Change class:** correction — corrects: observed: waiting requests could lose their place after a quiet interval or when the waiting list filled — surface: Local Verify waiting list

**Side effects:** The coordinator persists the revision and retains pending demand while storage is unavailable. A permanently full list can prolong a wait.

The lease holder saves the PR head and base ref alongside the existing waiting data. The file format is backward compatible. An older row without revision information is checked against GitHub before automatic admission. Existing holds save the revision when they take custody of a waiter. Previous installers can read the extra fields but resume their historical idle-expiry policy if rolled back.

The existing bounded sweep checks waiting requests. When a queue slot is available and main is healthy, it makes an ordinary verification request. Drafts and changed revisions cannot trigger a stale automatic request. GitHub lookup failure leaves the waiter intact. Queue capacity, launch safety, verification results and merge rules remain under their existing owners.

The waiting list refuses new work when full instead of evicting existing requests. The response exposes whether the request was recorded. A failed persistence write also returns an unsaved response and restores any previous in-memory row. An operator release that cannot persist its saved demand remains pending. Roll back by reverting the commit. Before doing so, preserve any currently waiting PR numbers because the historical idle threshold will apply again.

## Rebuild on current main (2026-12-13)

Rebuilt from PR #3937 head 53ad9b5b onto main 62c15b6d. Newer main behavior is kept: the `merge-conflict` waiter removal and refusal code, the stacked-start and recorded-failure rerun codes, the configurable queue cap (`queueCap()` now also bounds the automatic re-offer), the recovery lift (`lineHealthy()` now also gates the automatic re-offer), and the durable rerun spend that happens before the queue entry exists (the PR's later spend call was dropped in favor of it). The `mergeable` field stays in the PR read; `isDraft` is added beside it.

## Review corrections (2026-12-13, r1)

Three recovery paths kept saved demand durable only on the ordinary path. Now: (1) with queue controls switched off, a held change's saved queue entry that meets a full queue goes onto the waiting list with its saved head and base, so a later push starts a new wait instead of inheriting the old place; (2) an operator release whose waiting-list placement or queue write fails stays pending without spending the unreadable-PR retry budget, so a full list or failed write never ends the hold with nothing placed; (3) with controls off, a wanted-only hold or a still-admitting front that is refused for a full queue and not recorded on the waiting list keeps its saved mark and is asked again on the next tick, across restarts. Admission gates are unchanged. A release blocked by a permanently full list stays pending until a place frees or the operator acts; it is visible as releasing in the operator view.

## Seen before

- Searched: Compared the proposed changes and original pull request #3937 against main 62c15b6d on 13 December 2026.
- Found: 2026-12-13 review of the earlier reports and main. The November waiting list change covered idle expiry. Review also found demand could be lost during recovery.
- Differs: The coordinator persists the revision and retains pending demand while storage is unavailable. A permanently full list can prolong a wait.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 73873e7c00, tree e63775f8 on 62c15b6d. The switch-off path now saves the queued head and base. A full list or failed queue write leaves the release pending without spending the unreadable-PR allowance. The front and wanted-only paths retain their markers when waitingRecorded is false. The eight new cases exercise restart, moved head, prolonged refusal, failed persistence and eventual placement. The storage cases use spies. Persistent saturation can leave a release pending indefinitely. Verify against the operator and waiting suites on the screening machine. Keep away from #4021 in the same group because both change serviceSeams.ts.
