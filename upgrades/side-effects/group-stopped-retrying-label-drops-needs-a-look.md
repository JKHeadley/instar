- **Harm:** When the agent stops restarting a project on its own, the Work page showed the label "I stopped retrying: needs a look". Those last words asked the owner to step in even though the stop was made by the program itself and required no owner look.
- **Smallest change:** Change the server wording for the stopped-retrying project state from "I stopped retrying: needs a look" to "I stopped retrying", and update the matching wording in the capability index.
- **Left out on purpose:** The internal state value ("stopped-retrying"), how projects are sorted, the visual mark, and the explanation sentence shown underneath the label all stay as they are. When recent work appears on a project, that still takes precedence over this label. Adding a last-worked date to the label is left out of this change so it stays separate from changes to the project-rows route.

# Side-Effects Review — Group: a project the agent stopped restarting no longer says it needs a look

**Version / slug:** `group-stopped-retrying-label-drops-needs-a-look`

**Change class:** correction — corrects: observed: the project state label for stopped-retrying read "I stopped retrying: needs a look", asking the owner to look at a stop made by the program itself — surface: PROJECT_STATE_WORDS

## Summary of the change

Change PROJECT_STATE_WORDS["stopped-retrying"] from "I stopped retrying: needs a look" to "I stopped retrying" and update the workProjects entry in the capability index to match.

## Composition

The single member is upgrades/side-effects/stopped-retrying-label-drops-needs-a-look.md, with its plain record upgrades/side-effects/stopped-retrying-label-drops-needs-a-look.eli16.md and its release fragment upgrades/next/stopped-retrying-label-drops-needs-a-look.md.

## Decision-point inventory

The state-selection rules are unchanged: done wins over paused, paused wins over parked, and parked maps to stopped-retrying. Only the server-owned string for stopped-retrying loses ": needs a look".

## 1. Over-block

None. No action, project, or route is blocked.

## 2. Under-block

The explanation sentence underneath the label (stopped.words) and the row sorting and mark are intentionally left unchanged by this edit; only the state label stops asking for a look.

## 3. Level-of-abstraction fit

Simplest sound route: Changing the single server-owned PROJECT_STATE_WORDS table updates every surface that reads stateWords from the server, alongside the capability index description.

## Framework generality

The same server response and wording are used regardless of which agent framework runs the project.

## 4. Signal and authority

Display wording only. The label grants, blocks, and decides nothing, and never treats an automatic stop as an owner pause. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model decision is added or changed. The server looks up a fixed string in PROJECT_STATE_WORDS.

## 5. Interactions

The state key "stopped-retrying", recent-work precedence from the base commit, owner-pause precedence, and the stopped explanation field remain independent of this string change.

## 6. External surfaces

One existing state label in GET /work/projects and GET /mobile/work/projects ("I stopped retrying") and the matching line in /capabilities. No new route, setting, button, or notice.

## 6b. Operator-surface quality

No dashboard or app code file changes directly, because every surface reads `stateWords` from the server's `PROJECT_STATE_WORDS` table. The visible change is one shorter status label on the Work page's Projects list.

1. **Leads with its primary action:** unchanged. Removing ": needs a look" stops implying an owner action that does not belong to this state.
2. **Raw internals as primary content:** none. The internal state key `stopped-retrying` stays behind the plain label "I stopped retrying".
3. **Destructive actions de-emphasized:** no button or action changes.
4. **Plain language at phone width:** the label is shorter ("I stopped retrying" instead of "I stopped retrying: needs a look"), so it fits more cleanly on a phone screen.

**Agent proposes, operator approves:** unchanged. An automatic stop by the loop is still kept separate from an owner pause.

## 6c. Delight the user

A project the agent stopped restarting no longer tugs at the owner's attention with "needs a look". The status label now states the fact plainly.

- Screenshots: no visible change in layout or parts; only the words of an existing state label, set in src/core/projectStateWords.ts, are shorter

## 7. Multi-machine posture

Every machine serving GET /work/projects or GET /mobile/work/projects uses the server constant from its own installed build. A machine that has not updated yet still serves the older label until it updates; no stored or replicated record changes.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A project whose automatic restarts stopped is now labelled plainly as "I stopped retrying" without asking the owner to look. Without the change, the planned checks fail on their assertions: the unit check expects a project the loop gave up on to read "I stopped retrying" (never paused by the owner, while done still wins), and the end-to-end check expects a project whose restarts stopped, with no recent work, to return state "stopped-retrying" and stateWords "I stopped retrying" from GET /work/projects.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. This is a static string edit with no background work, loop, or retry behavior.

## Evidence pointers

tests/unit/work-projects-read.test.ts and tests/e2e/work-door-project-rows-alive.test.ts. Without the change, the planned checks fail on their assertions: the unit check expects a project the loop gave up on to read "I stopped retrying" (never paused by the owner, while done still wins), and the end-to-end check expects a project whose restarts stopped, with no recent work, to return state "stopped-retrying" and stateWords "I stopped retrying" from GET /work/projects.

## Seen before

- **Searched:** the server state-word table, the capability index, the Work door guides, and the agent awareness notes for Work projects.
- **Found:** the awareness note already used "I stopped retrying", while PROJECT_STATE_WORDS and the capability index still carried ": needs a look".
- **Difference:** both server strings now match the shorter wording without changing state selection, sorting, or the explanation underneath.

## Constitution check

One completed run on 1 January 2027, 113 standards, no possible point named. Nothing was changed for it.

## Second-pass review

**Reviewer:** Project Momentum, another session than the builder. The words were read by Project Alignment.

**Verdict:** PASS on the code, by reading, on 1 January 2027 (message 82d44fbe).

1. Both changes in the running program only remove the request for attention.
2. The reviewer read the unit and route cases and ran no test. The results stand in the evidence.
3. The state, its place in the list, its mark and the explanation under it stay as they were.
