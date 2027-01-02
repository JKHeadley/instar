# A project with recent work says so first even after restarts stop: side effects

**Change class:** correction — corrects: observed: on the Work page, a project with recent work read "I stopped retrying: needs a look" after the automatic restart limit was used up — surface: Work page project rows

Tier 1. Runtime file: src/server/workProjectsRoutes.ts. Test file: tests/unit/work-projects-quiet-stalled.test.ts, tests/unit/console-project-rows.test.ts, tests/integration/work-door-project-actions.test.ts and tests/e2e/work-door-project-rows-alive.test.ts.

- **Harm removed.** On the Work page, a project that had recent work still read "I stopped retrying: needs a look" once our automatic restart limit was used up. That limit counts our own restarts, the owner can do nothing about it, and the headline placed the project among items asking for attention.
- **Smallest change.** When a project is parked only because an automatic restart limit was reached, keep a direct or recorded pause and verified completion first, show "Waiting on you" with its reason when an owner decision is open, and otherwise lead with "Last work · yesterday" or today's local time when verified work exists within the last day and the latest check is readable. Sort by the displayed state while keeping the restart details behind the tap, and keep a paused project from asking for the owner in Chats unless one of its cards is waiting.
- **Left out on purpose.** Every retry rule, the parked flag itself, the restart explanation behind the tap, who may see which projects, and all settings, timers, stores and messages stay unchanged. Recent work is what the records show, at most a day old; after one day without work the sentence about the restart limit is the headline again. Separate inspection summaries outside the Work routes still read the underlying parked state.
- **Over-block and under-block.** A parked project whose records show work within the last day will not sit at the top of the Work page under restart-limit warnings until a full day passes without work. The restart explanation remains inside the opened row.
- **Failure.** If the latest check is unreadable, or if timestamps are missing, invalid, in the future, or at least one day old, the row keeps the existing restart-limit headline.
- **Does the server wait?** No. The Work route computes the displayed headline in memory from timestamps and flags already loaded for the response.
- **Layer and authority.** Display only. The underlying verdict, parked flag, restart limits, retry policy, and owner visibility checks do not change. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Runs on the server answering the Work read, using the reader's time zone for day and time wording. Non-owner phones still receive an empty list before any cached owner answer is read.
- **External surfaces.** Changes only the displayed `state`, `stateWords`, sort position, `waitingOnYou`, and paused-row `chatNeedsOwner` on existing Work project rows. No new route, setting, store, timer, or message.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** `src/server/workProjectsRoutes.ts` (state settlement, row extras, sorting, pause handling, and the existing one-day `MOVING_MS` window) and the Work project tests.
- **Found:** The route already had a one-day recent-work cutoff (`MOVING_MS`), day and time wording (`dayWords`), and a separate `stopped` field carrying the restart explanation.
- **Difference:** Parked rows previously stayed on `stopped-retrying` ahead of both fresh work and owner decisions, sorted above stalled work, and could leave a paused project asking for the owner in Chats. This change reuses the existing window and wording so owner decisions lead with "Waiting on you" and fresh work leads with "Last work · …", while keeping `stopped` intact and keeping paused rows quiet in Chats unless a card waits.

## Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **One day is a fixed limit.** It is the same day the page already uses to call a project "Moving". After it, the row no longer claims fresh work and says plainly that restarts stopped; nothing is approved, sent or stopped by it.
- **The old label still says "needs a look" after a day without work.** Right, and not solved here. A small change of its own right behind this one takes those words out of the label; this one only changes which words lead.

## Framework generality

The same Work route logic applies regardless of which agent framework ran the project session.
