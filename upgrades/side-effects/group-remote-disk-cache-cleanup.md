- **Harm:** The disk space notice offered to clear caches on a named computer. The forwarding route used a local sign-in that the other computer rejected. One refused preview reproduced this on 26 December. Cleanup used the same route. The number of notices does not measure failed cleanups.
- **Smallest change:** Use the existing signed connection between registered computers of one agent. The recipient limits the run to the npm cache and eligible Xcode build files. The offer counts only those two categories.
- **Left out on purpose:** Automatic settings, disk checks, the one-run limit and the local manual cleanup keep their existing behavior. Local cleanup can still trim the transcript archive and remove interrupted updates.

# Side-Effects Review — Group: disk cleanup on another computer reaches the two advertised caches

**Version / slug:** `group-remote-disk-cache-cleanup`

**Change class:** correction — corrects: observed: a remote cleanup preview was refused on 26 December 2026 because the sending computer used its own local sign-in. — surface: the disk space notice and its manual cleanup request.

## Summary of the change

The receiving server passes its cache restriction through the runner to the child. Both remote delivery formats use that restriction.

## Composition

The single member is upgrades/side-effects/remote-disk-cache-cleanup.md, with its plain record upgrades/side-effects/remote-disk-cache-cleanup.eli16.md and its release fragment upgrades/next/remote-disk-cache-cleanup.md.

## Decision-point inventory

A preview alone would leave the advertised action broken. Using the ordinary unrestricted child could discard transcript data. The new command permits manual cleanup of just the two advertised caches.

## 1. Over-block

A computer without the signed command may need an update before it accepts the request.

## 2. Under-block

Automatic cleanup being off does not block a manual request. Only updated recipients protect the other categories on remote delivery. A local manual run retains its broader scope.

## 3. Level-of-abstraction fit

Simplest sound route: The receiving child skips both extra categories even when another process holds the cache lock.

## Framework generality

The computer doing the work decides what the request may clear.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

No forwarding to a third computer, redirect, local retry or extra approval store. The signed request uses the existing authority check and replay protection.

## 6. External surfaces

The disk notice estimates the two caches. Live cleanup sends the ordinary result. A silent preview sends no manual notice.

## 7. Multi-machine posture

The signed request needs updated peers. Older recipients may refuse it. An updated recipient still accepts an authenticated older delivery naming itself. Only an updated receiver enforces the new limit.

## 8. Rollback cost

Revert the change to restore the earlier forwarding behavior. Reverting cannot restore cleared cache files. Tools can rebuild them.

## Conclusion

An accepted request starts one run. Only its result shows how much space was freed. One preview failed before the change. After installation, check the next requested remote run for acceptance and its separate result on the named computer. No live cleanup was used to test this.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing runner closes the run. A refused or uncertain request ends without a retry.

## Evidence pointers

tests/e2e/disk-steward-lifecycle.test.ts, tests/integration/disk-steward-routes.test.ts, tests/integration/pool-route-get-signed.test.ts, tests/unit/PostUpdateMigrator-diskSteward.test.ts, tests/unit/diskSteward.test.ts. One preview failed before the change. After installation, check the next requested remote run for acceptance and its separate result on the named computer. No live cleanup was used to test this.

## Seen before

- **Searched:** the notice, agent instructions, route, peer permissions and each removal in the child process.
- **Found:** the local sign-in did not travel. A normal run can also remove old transcript data and interrupted updates.
- **Changed:** the updated receiver sets the two-cache limit before starting the child. It applies the same limit to authenticated deliveries from older senders.

## Constitution check

One completed run on 26 December 2026 at 08:11 Pacific checked 113 standards. The result was two possible concerns, both addressed below.

- **Rule 31.** An older recipient has no handler for the new signed command. An updated sender never retries through the old route. An updated recipient also narrows an authenticated legacy delivery to the two caches. Two older computers retain the previous behavior until updated.
- **Rule 62.** The reviewers assessed the source. The test runs use temporary data. There is no claim of a live cleanup or delivered result. After installation the next authorized request must be checked on the named destination and its report checked separately.

## Second-pass review

**Reviewer:** Ladder Operations read the code, Identity reviewed permission and scope, and Disk Steward reviewed the meaning. These reviewers did not write the change.

**Verdict:** PASS on the code and meaning by independent reading on 26 December 2026, fix 55f475d9. Test receipts are separate.

The first draft only allowed a silent preview. The reviewers pointed out that the offer is to clear space and that the normal child also trims archives and interrupted updates. The revised receiver sets the two-cache limit, preserves authenticated older deliveries and sends the usual result for a live run. The reviewers read the difference and accepted it.
