# Disk cleanup on another computer reaches the two advertised caches: side effects

**Change class:** correction — corrects: observed: a remote cleanup preview was refused on 26 December 2026 because the sending computer used its own local sign-in. — surface: the disk space notice and its manual cleanup request.

Tier 1. Runtime file: src/commands/server.ts, src/core/MeshRpc.ts, src/core/MeshRpcClient.ts, src/core/PostUpdateMigrator.ts, src/core/meshVerbFenceClass.ts, src/monitoring/DiskSteward.ts, src/monitoring/diskSteward/pruneRunner.ts, src/monitoring/diskStewardMain.ts, src/server/diskStewardRoutes.ts. Test file: tests/e2e/disk-steward-lifecycle.test.ts, tests/integration/disk-steward-routes.test.ts, tests/integration/pool-route-get-signed.test.ts, tests/unit/PostUpdateMigrator-diskSteward.test.ts, tests/unit/diskSteward.test.ts.

- **Harm removed.** The disk space notice offered to clear caches on a named computer. The forwarding route used a local sign-in that the other computer rejected. One refused preview reproduced this on 26 December. Cleanup used the same route. The number of notices does not measure failed cleanups.
- **Smallest change.** Use the existing signed connection between registered computers of one agent. The recipient limits the run to the npm cache and eligible Xcode build files. The offer counts only those two categories.
- **Left out on purpose.** Automatic settings, disk checks, the one-run limit and the local manual cleanup keep their existing behavior. Local cleanup can still trim the transcript archive and remove interrupted updates.
- **Over-block and under-block.** The receiving computer accepts only its own name and the signed command from a registered peer. The sender cannot expand the list of caches.
- **Failure.** A busy computer reports the current run. An unknown command may require an update. An uncertain result is reported without retrying or starting a local cleanup.
- **Does the server wait?** The request returns a run reference. Check that reference on the target computer. The report follows the actual cleanup.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The signed request needs updated peers. Older recipients may refuse it. An updated recipient still accepts an authenticated older delivery naming itself. Only an updated receiver enforces the new limit.
- **External surfaces.** The disk notice estimates the two caches. Live cleanup sends the ordinary result. A silent preview sends no manual notice.
- **Rollback.** Revert the change to restore the earlier forwarding behavior. Reverting cannot restore cleared cache files. Tools can rebuild them.

## Seen before

- **Searched:** the notice, agent instructions, route, peer permissions and each removal in the child process.
- **Found:** the local sign-in did not travel. A normal run can also remove old transcript data and interrupted updates.
- **Changed:** the updated receiver sets the two-cache limit before starting the child. It applies the same limit to authenticated deliveries from older senders.

## Constitution check

One completed run on 26 December 2026 at 08:11 Pacific checked 113 standards. The result was two possible concerns, both addressed below.

- **Rule 31.** An older recipient has no handler for the new signed command. An updated sender never retries through the old route. An updated recipient also narrows an authenticated legacy delivery to the two caches. Two older computers retain the previous behavior until updated.
- **Rule 62.** The reviewers assessed the source. The test runs use temporary data. There is no claim of a live cleanup or delivered result. After installation the next authorized request must be checked on the named destination and its report checked separately.

## Framework generality

The computer doing the work decides what the request may clear.
