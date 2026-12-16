# Worktree cleanup: durable writes off the server's event loop (plain-English overview)

**Change class:** correction — corrects: observed: the live worktree-cleanup test, which requires the server to never stall for more than 1 s during a cleanup, failed five times between 25 Nov and 16 Dec 2026 with stalls of 1.06 s to 4.5 s (3.19 s on #4737), each time under load; the server-side runner wrote its run record and rows with blocking writes and a blocking flush to disk. — surface: the server-side worktree reclaim runner's durable writes on the event loop

The server cleans up old worktrees by starting a separate helper process. Before and after it starts the helper, the server writes a few small records so it can pick up where it left off after a restart. It wrote them with blocking calls, including a forced flush to disk. When the disk was busy, one flush could take seconds, and the whole server waited with it.

Now those writes happen in the background. The order is the same: the start is recorded before the helper is started, and the end is recorded before the cleanup counts as finished. Because the server can now do other work while it waits for a write, a second cleanup could in principle have started in that gap; a flag taken before the first wait prevents that, and the server's start-up recovery is shared so it cannot adopt a cleanup that is still starting.

## Seen before

- **Searched:** the local-verify run logs and journal for failures of tests/integration/agent-worktree-reclaim-live.test.ts; the runner's git history; the reaper spec docs/specs/reaper-removal-out-of-process.md.
- **Found:** 2026-11-25 (two failures, 4.52 s and 2.24 s), 2026-12-12 (2.06 s), 2026-12-16 (1.06 s, and 3.19 s on #4737); each passed when run again alone. The removal itself was already moved out of the server by the reaper work; these writes were the part left on the server's event loop.
- **Differs:** earlier sightings were rerun and passed; this removes the blocking calls the test was catching instead of rerunning.
