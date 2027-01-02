- **Harm:** On the Work page, a project that had recent work still read "I stopped retrying: needs a look" once our automatic restart limit was used up. That limit counts our own restarts, the owner can do nothing about it, and the headline placed the project among items asking for attention.
- **Smallest change:** When a project is parked only because an automatic restart limit was reached, keep a direct or recorded pause and verified completion first, show "Waiting on you" with its reason when an owner decision is open, and otherwise lead with "Last work · yesterday" or today's local time when verified work exists within the last day and the latest check is readable. Sort by the displayed state while keeping the restart details behind the tap, and keep a paused project from asking for the owner in Chats unless one of its cards is waiting.
- **Left out on purpose:** Every retry rule, the parked flag itself, the restart explanation behind the tap, who may see which projects, and all settings, timers, stores and messages stay unchanged. Recent work is what the records show, at most a day old; after one day without work the sentence about the restart limit is the headline again. Separate inspection summaries outside the Work routes still read the underlying parked state.

# Side-Effects Review — Group: a project with recent work says so first even after restarts stop

**Version / slug:** `group-recent-work-leads-when-restarts-stop`

**Change class:** correction — corrects: observed: on the Work page, a project with recent work read "I stopped retrying: needs a look" after the automatic restart limit was used up — surface: Work page project rows

## Summary of the change

Reuse the Work route's existing one-day recent-work window and day or time wording on parked project rows so open owner decisions lead with "Waiting on you" and fresh verified work leads with "Last work · …", while keeping retry details in `stopped`, sorting by the displayed state, and keeping paused projects from asking for the owner in Chats unless a waiting card belongs to them.

## Composition

The single member is upgrades/side-effects/recent-work-leads-when-restarts-stop.md, with its plain record upgrades/side-effects/recent-work-leads-when-restarts-stop.eli16.md and its release fragment upgrades/next/recent-work-leads-when-restarts-stop.md.

## Decision-point inventory

Direct owner pauses, recorded pauses, and verified completion stay first, and a paused project asks nothing in Chats unless a waiting card belongs to it. Any open owner decision leads with "Waiting on you" and carries its reason unless a board card alone names it. Fresh work strictly under 24 hours old from evidence changes, progress, or verified session work leads with "Last work · …" when the latest check is readable; message arrival alone never counts.

## 1. Over-block

A project with an unreadable latest check stays on the restart-limit headline even if an earlier timestamp is under a day old.

## 2. Under-block

Recent work is what the records show, at most a day old; if a project worked only through an untracked path not recorded in evidence, progress, or verified session work, the restart-limit headline stays.

## 3. Level-of-abstraction fit

Simplest sound route: Changing the shared composition helper in `src/server/workProjectsRoutes.ts` covers the console Work read, the mobile Work read, and action row responses in one place without duplicating state logic in clients.

## Framework generality

The same Work route logic applies regardless of which agent framework ran the project session.

## 4. Signal and authority

Display only. The underlying verdict, parked flag, restart limits, retry policy, and owner visibility checks do not change. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model decision is added. The route computes the displayed headline and owner-attention flag deterministically from existing timestamps, check readability, pause records, and owner-decision flags.

## 5. Interactions

Leaves `STOPPED_WORDS` untouched for separate wording work and reuses `newestWork` and `workedAt` without changing summary ingestion. Sets `chatActivity` to null on promoted parked rows so past work is never folded into background live sessions, leaves `workElsewhere` unaffected because promoted rows start with "Last work · " rather than "Moving", and updates older console row fixtures to include an open failing check so they keep exercising the stopped state.

## 6. External surfaces

Changes only the displayed `state`, `stateWords`, sort position, `waitingOnYou`, and paused-row `chatNeedsOwner` on existing Work project rows. No new route, setting, store, timer, or message.

## 6b. Operator-surface quality

No dashboard file is edited, but `src/server/workProjectsRoutes.ts` shapes the headline, sort order, and Chats owner flag shown on the Work page in the console and on the owner's phone.

1. **Leads with its primary action:** owner decisions lead with "Waiting on you" at the top of the list; working projects lead with when work last happened and move out of the attention group; paused projects ask nothing on their own unless a waiting card belongs to them.
2. **Raw internals as primary content:** our internal restart counter no longer leads the row when real work is happening; the restart explanation stays behind the tap.
3. **Destructive actions de-emphasized:** no action button is added or changed.
4. **Plain language at phone width:** short headlines ("Waiting on you", "Last work · yesterday", or "Last work · 6:00 AM") fit cleanly on one line at phone width.

**Agent proposes, operator approves:** unchanged. No permission, pause, finish, or retry rule changes.

## 6c. Delight the user

The owner stops seeing false "needs a look" warnings for projects that are actively moving, sees real owner decisions first, is not nudged in Chats by paused projects on their own, and still finds the restart explanation one tap away.

- Screenshots: no visible change in layout or parts — the page file is unchanged; the sentence in the headline of an existing project row differs.

## 7. Multi-machine posture

Runs on the server answering the Work read, using the reader's time zone for day and time wording. Non-owner phones still receive an empty list before any cached owner answer is read.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Recent work and open owner decisions are no longer hidden behind our internal restart limit on the Work page, paused projects ask nothing in Chats on their own, and the restart limit details stay available behind the tap. Without the change, the planned cases in planned-red.txt fail on these behaviours: the real server Work read keeps the weekly restart-limit headline despite fresh progress while keeping an owner-waiting project out of the working group in the Inbox response; the paired owner phone gets a stopped state alongside fresh tool-based session work while a second reader must see neither the project nor the work; a parked project with recent work sorts ahead of a stalled project instead of after it and omits the work day or time; and a parked verdict hides open owner decisions or leaves a recorded pause asking for the owner in Chats. Run on a Mac mini joined with main on 1 January 2027: 33 of 37 cases pass and exactly the four planned ones fail.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. This is a pure read-time display adjustment on existing project reads. It starts no background loop, timer, or retry.

## Evidence pointers

tests/unit/work-projects-quiet-stalled.test.ts, tests/unit/console-project-rows.test.ts, tests/integration/work-door-project-actions.test.ts and tests/e2e/work-door-project-rows-alive.test.ts. Without the change, the planned cases in planned-red.txt fail on these behaviours: the real server Work read keeps the weekly restart-limit headline despite fresh progress while keeping an owner-waiting project out of the working group in the Inbox response; the paired owner phone gets a stopped state alongside fresh tool-based session work while a second reader must see neither the project nor the work; a parked project with recent work sorts ahead of a stalled project instead of after it and omits the work day or time; and a parked verdict hides open owner decisions or leaves a recorded pause asking for the owner in Chats. Run on a Mac mini joined with main on 1 January 2027: 33 of 37 cases pass and exactly the four planned ones fail.

## Seen before

- **Searched:** `src/server/workProjectsRoutes.ts` (state settlement, row extras, sorting, pause handling, and the existing one-day `MOVING_MS` window) and the Work project tests.
- **Found:** The route already had a one-day recent-work cutoff (`MOVING_MS`), day and time wording (`dayWords`), and a separate `stopped` field carrying the restart explanation.
- **Difference:** Parked rows previously stayed on `stopped-retrying` ahead of both fresh work and owner decisions, sorted above stalled work, and could leave a paused project asking for the owner in Chats. This change reuses the existing window and wording so owner decisions lead with "Waiting on you" and fresh work leads with "Last work · …", while keeping `stopped` intact and keeping paused rows quiet in Chats unless a card waits.

## Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **One day is a fixed limit.** It is the same day the page already uses to call a project "Moving". After it, the row no longer claims fresh work and says plainly that restarts stopped; nothing is approved, sent or stopped by it.
- **The old label still says "needs a look" after a day without work.** Right, and not solved here. A small change of its own right behind this one takes those words out of the label; this one only changes which words lead.

## Second-pass review

**Reviewer:** Project Momentum, another session than the builder and the session that prepared the heads. The words were read by Project Alignment.

**Verdict:** PASS on the meaning, on 1 January 2027 (message 252028e1). The tested version after it differs in two older test files only.

1. The reviewer read the difference and the reader of the value in the list of chats.
2. Does a paused project still ask the owner for something? No. Both ways of a pause leave out the project's own requests. A card that waits for the owner still counts.
3. The reviewer tried the real expression on its own in 32 combinations of a pause, three marks of a project and a card. All were right.
4. Is every decision of the owner shown as his turn, also behind a stopped retry? Yes, asked for by the reviewer and built.
5. The full list and a browser were not run by the reviewer.
