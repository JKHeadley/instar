# Side-Effects Review — owner tree places registered project chats under Projects

**Version / slug:** `owner-tree-registry-placement`
**Date:** `2026-11-28`
**Author:** `echo (Telegram Parity, asked by the Chief of Staff after the owner's 14:20 report)`
**Second-pass reviewer:** `independent read-only reviewer subagent (see the Second-pass review section)`

## Summary of the change

The owner's grouped chat list showed chats that are plainly projects under "Not in a group yet". The tree read (`GET /mobile/conversation-graph/tree`, `sections`) took project placement only from Chief of Staff tracking (the loop's project summary and its creation placement snapshot). Jobs+Projects bound all 11 named chats in the projects registry (11 of 11), while Chief of Staff tracking holds 0 of 11, so they stayed ungrouped.

This change adds the projects registry as a second, read-only project source:
- `src/core/workFrontDoorsGraph.ts`: `registryTreeProjects` (active projects with exactly one Telegram topic; leaves out archived, paused, task rows, bad ids, a topic bound twice and the Chief of Staff topic) and `mergeTreeProjects` (tracked projects first; the registry adds only conversations they do not hold).
- `src/core/ownerTreeProjectMembership.ts`: a registry key counts as a project in the ancestry walk, but a Chief of Staff confirmed project anywhere up the chain wins, and a chat the tracked walk withholds (unknown or invisible ancestor) stays withheld. The snapshot must still be complete, as before. A registry project whose own ancestry reaches another project is passed through at any depth: it becomes that project's child, and its chats nest under it inside the outer project.
- `src/core/conversationGraphRead.ts`: a registry project the tree cannot show as its own row (not in the viewer's tree, its ancestry withheld, in an owner group, or inside another project, which places it as a child) is skipped and its conversation is treated as in no project, instead of making the whole placement incomplete. Tracked projects stay strict.
- `src/server/ConversationGraphSurface.ts`, `src/server/AgentServer.ts`, `src/server/ConversationGraphReadSource.ts`: the surface reads `initiativeTracker.list({kind:'project'})` once a response into the project list; the read model passes that list's registry keys to the membership, so rows and membership come from one registry read.

## Decision-point inventory

- `registryTreeProjects` filter: which registry rows become projects. Deterministic, no judgment.
- Read-model skip rule for registry projects: owner group placement wins over a registry binding.

## 1. Over-block

A registry project in an owner group is not shown as a project row; the owner's group shows it, as today. A topic bound to two active projects (145840 today) gets no project row until one binding is fixed.

## 2. Under-block

A wrong registry binding places a chat under the wrong project. Jobs+Projects owns the registry rows; the change only reads them. Placement is display only: it grants no access, and the viewer filter still runs before any row is exposed.

## 3. Level-of-abstraction fit

The registry is read where the tracked projects are already composed (the surface), and the membership walk takes it the same way it takes confirmed projects. No new route, no new store.

## 4. Signal vs authority compliance

- [x] Read-only. Reading the registry creates no Chief of Staff tracking or monitoring binding, and changes no authority.

## 4b. Judgment-point check

None: the rules are deterministic.

## 5. Interactions

- Suggestions (`ConversationGraphSuggestionService`) still read only Chief of Staff projects; registry projects are not offered as suggestions.
- `placementComplete`: unchanged for tracked projects; a skipped registry project no longer forces it false.
- An unreadable registry: the route's catch around `projects()` makes the tree say `projects: 'unknown'`, so the read model has no project list and does no section placement; the membership never reads the registry itself, so the tree still answers 200 (round-1 blocker: the membership used to read it unguarded and answered 500).
- Owner groups whose front door or child is a registry topic carry that project's label (`project`), as they do for tracked projects; the group stays the owner's.
- A chat under a registry project that is skipped because it sits in an owner group is treated as in no project (ungrouped unless the owner grouped it). A chat the graph places (owner group or delegation) keeps that placement even when a registry project holds it.
- A malformed legacy registry file that the tracker reads as empty places only tracked projects, exactly as before this change: registry-only project chats then show in Ungrouped with placement complete, which is the owner's report this change fixes, not a new wrong placement. Making the tracker report an unreadable file is separate work for Jobs+Projects, which owns the registry.
- A chat below an owner-grouped chat in a registry project's branch is not placed in the project either (the owner's group holds that branch); it shows in Ungrouped unless the owner grouped it too.

## 6. External surfaces

The owner's grouped chat list (dashboard and, once Apple ships its reader, the native apps) shows registered project chats under Projects.

## 6b. Operator-surface quality

Display data only; no new screen. Dashboard makeover owns the presentation change.

## 7. Multi-machine posture

The registry is read on the machine that serves the tree, like the Chief of Staff snapshot. A machine whose registry copy is behind can show a stale binding: fewer chats placed, or a chat under a project it has since left (the same risk as a wrong binding, section 2).

## 8. Rollback cost

Revert the commit; placement returns to Chief of Staff tracking only.

## Evidence pointers

- Studio `GET /projects`, 2026-11-28 14:35 PT: 28 projects, each with `telegramTopicId` or none; 145840 bound to two active projects.
- Jobs+Projects, 2026-11-28 14:24 PT: registry 11 of 11, Chief of Staff tracking 0 of 11.

## Second-pass review

**Reviewer:** independent-verifier (claude-code subagent), read-only, launched by the Telegram Parity session with no part in writing the change; it worked from the uncommitted diff only.
**Verdict:** CONCUR, after two rounds.
- Round 1, NOT CONCUR. Blocking: the registry read inside the membership was unguarded, so a throwing `InitiativeTracker.list` escaped `model.tree` and answered 500 (`src/server/AgentServer.ts` membership wiring, `src/server/conversationGraphRoutes.ts:109-115`). Non-blocking: a registry project cut a tracked project's ancestry short; owner groups gain registry labels; §7 overstated. All fixed: `ownerTreeProjectMembershipWithRegistry` withholds placement on a read failure, the walk lets tracked projects win, the docs were corrected, and tests were added for each.
- Round 2 (Claude), CONCUR: the failure path answers with `projects: 'unknown'` and no placement; a tracked project up the chain wins with no duplicate row (`src/core/ownerTreeProjectMembership.ts:30-40`, `src/core/conversationGraphRead.ts:367-372`); a withheld registry row still makes placement incomplete; docs match the code. Remaining gap, not blocking: no test of the surface composing `registryProjects` without `suggestions`, nor of the AgentServer wiring.

**Reviewer (different model family):** Codex CLI (`codex exec --sandbox read-only`), no author context, on the same working tree, 2026-11-28 15:05 PT.
- Round 1, NOT CONCUR. Blocking: a registry project nested under another registry project rendered as a root; a registry project with withheld ancestry still got a project row. Non-blocking: the route and the membership read the registry separately (two snapshots in one response); no test covered the production wiring. All fixed: the walk nests a registry project under the project its ancestry reaches (`src/core/ownerTreeProjectMembership.ts`), a registry row whose membership is withheld is skipped (`src/core/conversationGraphRead.ts`), membership takes the registry keys from the response's project list (one read), and `tests/e2e/conversation-graph-tree-alive.test.ts` checks the production tree read reads the registry once.
- Round 2, NOT CONCUR. Blocking: a chat under a nested registry project was cut loose into Ungrouped; an owner-grouped descendant of a registry project made the whole placement incomplete. Non-blocking: a malformed legacy registry file reads as empty, so placement falls back to tracked projects only (the behaviour before this change, recorded here); the e2e spy did not prove the read source passes the keys through. Fixed: the walk passes a nested registry project through at any depth; a registry assignment on an owner-grouped chat yields to the group; tests for both, and `tests/unit/conversation-graph-read-source-membership.test.ts` for the pass-through.
- Round 3, NOT CONCUR. Blocking: an owner-grouped chat in the middle of a registry branch left the chats below it queued under a node never visited, so placement went incomplete. Fixed: a registry assignment yields when any chat on its project path is owner-grouped (`ownerGroupedOnPath`, `src/core/conversationGraphRead.ts`), with a test. Non-blocking, recorded: the malformed-file wording above is now exact; the AgentServer callback that forwards the registry keys is a one-line pass-through not covered by a test (the read-source forwarding and the e2e registry read are).
- Round 4, NOT CONCUR. Blocking: a conversation-to-conversation delegation counted as an owner group, so a delegated registry chat could vanish from every section with placement complete. Changed in round 5 (below). Second finding, recorded as existing design rather than changed: a project branch over the per-node limit (20 children) makes placement incomplete and hides Ungrouped (work-front-doors "Shared owner tree sections": truncation keeps its explicit indicators and clients keep their existing display). The registry makes such a branch possible for more projects; how many live projects exceed the limit was not measured.
- Round 5, NOT CONCUR. Blocking: the round-4 rule made a chat delegated to a registry project fail placement and hide all of Ungrouped (a regression), and a registry project that itself delegates was dropped. Fixed with one rule: a registry binding is weaker than any certified graph placement (owner group or delegation), so a registry assignment yields when the chat or a chat on its project path has a graph parent. Every chat the graph places is then handled exactly as before this change; the test compares the tree with and without the registry. Non-blocking, recorded: the AgentServer forwarding of the registry keys to `ownerTreeProjectMembership` is a one-line pass-through with no dedicated test.
- Round 6, NOT CONCUR. Blocking: a group's project label could switch from its tracked project to a registry project. Fixed: a tracked project labels a group first, a registry project only when no tracked one does, with a test. Second finding kept as design and decided here (Chief of Staff stop rule: blocking means it changes the design): a registry project branch over the 20-child limit makes placement incomplete, which hides Ungrouped for that response, exactly as a tracked project's branch already does (work-front-doors "Shared owner tree sections"). Lifting that cap or making truncation local is a separate design change, not part of this fix. Non-blocking, recorded again: the AgentServer forwarding of registry keys has no dedicated test. Codex review stopped after round 6 on that basis.
