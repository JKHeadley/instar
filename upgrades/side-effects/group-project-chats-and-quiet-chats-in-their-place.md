# Side-Effects Review — Group: project chats stand under their project and quiet chats under Agent work

**Version / slug:** `group-project-chats-and-quiet-chats-in-their-place`

**Change class:** correction — corrects: observed: a chat could appear outside its project while its parent was still loading, and reviewed helper chats filled the main list when the separate order of chats was not available; and the list on the web ignored that older Telegram chats were marked as quiet, and mixed them with conversations that need attention — surface: the projects and the group Agent work in the list of conversations on the web, and the main list of conversations on the web

1. **Harm, one per member:** (1) A chat could appear outside its project while its parent was still loading. Reviewed helper chats could also clutter the main list when the separate order of chats was not available. (2) The list on the web ignored the quiet mark of older Telegram chats. They stood between the conversations that need attention.
2. **Smallest change:** (1) If a parent has yet to load, the list uses the visible project named on the row itself. Loose helper chats that were reviewed go under Agent work, by what each row already says. LIVE: on with the installation. (2) The quiet mark is used for the display only. Unread chats, pinned chats, projects, open conversations and questions stay visible. LIVE: on with the installation.
3. **Left out:** (1) Links, permissions, read status and message history stay as they are. (2) Links, permissions, read status and message history stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A chat stands under its project while the list loads | group-project-chats-and-quiet-chats-in-their-place.md | upgrades/side-effects/project-chats-and-quiet-chats-in-their-place.eli16.md |
| Quiet Telegram chats go under Agent work | group-project-chats-and-quiet-chats-in-their-place.md | upgrades/side-effects/project-chats-and-quiet-chats-in-their-place.eli16.md |

Both members change `dashboard/console/chats-model.js`: the first places chats, the second adds the quiet mark to the same rule. Both add cases to `tests/unit/console-chats-model.test.ts`. Both add cases to `tests/unit/console-chats-page.test.ts`. The second stands on the first. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both keep the main list of conversations to what needs attention, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** The second uses the group that the first fills. Without the first it would have to bring that group itself.
- **Which setting removes it?** For the placement a revert does. For the quiet chats a revert does.

## Side-effects questions

1. **Over-block:** No chat is hidden: a chat in a closed group still counts there and is found by search. No chat is lost: a quiet chat is found by search and comes back with its next unread message.
2. **Under-block:** Without a known project the list guesses nothing from a name. An older server may not send the quiet mark; then the chat stays where it was.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The list uses only rows and projects the viewer already gets. The mark opens or hides nothing; it only chooses the group. See docs/signal-vs-authority.md.
5. **Interactions:** The second uses the group that the first fills. Without the first it would have to bring that group itself. The order of chats sent by the server wins whenever it names a place. The quiet mark never counts as proof and never moves a chat out of a visible project.
6. **External surfaces:** The list of conversations on the web; The list of conversations on the web.
7. **Multi-machine posture:** The list uses what the answering computers send; a chat of a computer that did not answer can come later. The mark comes with each row from the computer that holds the chat.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored for the placement. Nothing is stored for the quiet chats.

## Framework generality

The list is the same for every engine. The quiet mark does not depend on the engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The placement: without the repair but with the new tests, joined with main, on the Mac mini on 28 December 2026: 195 of 198 cases of the two test files pass and exactly three fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52534168267) and the Mac mini and the MacBook Pro on 29 December 2026, taken over three runs: all 978 cases of the 28 named files pass (919 unit, 48 integration, 11 end to end), none skipped.
- The quiet chats: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 205 of 207 cases of the two test files pass and exactly two fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52535860847) on 29 December 2026: all 980 cases of the 28 named files pass (921 unit, 48 integration, 11 end to end), none skipped.

## 6b. Operator-surface quality

The list of conversations on the web: chats under their project, helper chats under Agent work. The list of conversations on the web: quiet Telegram chats under Agent work.

## 6c. Delight the user

The first look at the list shows what needs you.

The pictures come from a real browser with invented content.

The list of conversations before and after the first change, 390 points wide:

- Before: upgrades/side-effects/shots/web-chat-project-placement/before-390.png
- After: upgrades/side-effects/shots/web-chat-project-placement/after-390.png

The same list, 1280 points wide:

- Before: upgrades/side-effects/shots/web-chat-project-placement/before-1280.png
- After: upgrades/side-effects/shots/web-chat-project-placement/after-1280.png

The list of conversations before and after the second change, 390 points wide:

- Before: upgrades/side-effects/shots/web-chat-quiet-rows/before-390.png
- After: upgrades/side-effects/shots/web-chat-quiet-rows/after-390.png

The same list, 1280 points wide:

- Before: upgrades/side-effects/shots/web-chat-quiet-rows/before-1280.png
- After: upgrades/side-effects/shots/web-chat-quiet-rows/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The placement adds no loop or timer. The quiet chats add no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The project on the row was already sent; it is now also used while the parent is missing. The mark was already sent with each row; the list on the web did not read it.

## Constitution check

Checked for each change by 29 December 2026 (one check for the placement; one check for the quiet chats), every run completed; every point is answered in the member's record: One completed check for the placement against 113 standards with two questions about the design, both answered in its record, One completed check for the quiet chats against 113 standards without a finding.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/web-chat-project-placement/before-390.png, upgrades/side-effects/shots/web-chat-project-placement/after-390.png, upgrades/side-effects/shots/web-chat-project-placement/before-1280.png, upgrades/side-effects/shots/web-chat-project-placement/after-1280.png, upgrades/side-effects/shots/web-chat-quiet-rows/before-390.png, upgrades/side-effects/shots/web-chat-quiet-rows/after-390.png, upgrades/side-effects/shots/web-chat-quiet-rows/before-1280.png, upgrades/side-effects/shots/web-chat-quiet-rows/after-1280.png. Before, North trail stood among the other chats. Now it stands under its project Park, and two helper chats are together under Agent work with their two unread messages. Before, Garden planning and Greenhouse stood among the other chats. Now they are under Agent work, while the pinned chat, the chat with a question and the unread chat stay in view.

## Member: A chat stands under its project while the list loads

- **Harm:** A chat could appear outside its project while its parent was still loading. Reviewed helper chats could also clutter the main list when the separate hierarchy was unavailable.
- **Smallest change:** Use a visible registered project as a fallback when a parent has yet to load. Group eligible loose helper chats under Agent work using the information already on each row.
- **Left out on purpose:** The list keeps the existing conversation links, permissions, read status and message history.

### Summary of the change

A chat could appear outside its project while its parent was still loading. Reviewed helper chats could also clutter the main list when the separate hierarchy was unavailable. Use a visible registered project as a fallback when a parent has yet to load. Group eligible loose helper chats under Agent work using the information already on each row.

### Decision-point inventory

Use a visible registered project as a fallback when a parent has yet to load. Group eligible loose helper chats under Agent work using the information already on each row. Each browser uses the placement and activity fields returned by the machines that answered. An incomplete list can omit conversations on a later page.

### 1. Over-block

Without a known project the list cannot infer a new placement from the name. Older servers may omit the additional information.

### 2. Under-block

The list keeps the existing conversation links, permissions, read status and message history.

### 3. Level-of-abstraction fit

Simplest sound route: Use the project marker already returned for the row only when it names a project on the visible list. Reuse the existing grouping code and give an established placement priority. This avoids fetching a second hierarchy or inferring relationships from titles.

### Framework generality

All engines use the same dashboard code.

### 4. Signal and authority

The server controls which conversations, placement fields and projects each person receives. The page uses only those rows and visible project entries. No extra lookup exposes a hidden parent to a team member or guest. Grouping gives no right to open, read or send a message. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The server supplies the project and import fields. The page uses the existing list when those fields are absent.

### 6. External surfaces

Projects and Agent work in the web conversation list.

### 6b. Operator-surface quality

Open Projects in Chats to see project conversations and the separate Agent work group.

### 6c. Delight the user

A chat can appear under its project as soon as the first page arrives. The project keeps its place when the parent appears later.

I opened the four full-page views at 390 and 1280 pixels wide. Before the change, North trail appears under Other chats. After the change, the Park project shows two conversations, including North trail. The closed Agent work section shows two conversations and preserves the unread count. The right pane on desktop remains available for the selected conversation. Labels and controls fit both widths.

The browser check used invented chats without the separate hierarchy. Loading the parent later kept one copy of North trail under the project. Opening the group, filtering for an accented name, refreshing and restoring a conversation after a reply all passed.

Before: upgrades/side-effects/shots/web-chat-project-placement/before-390.png

After: upgrades/side-effects/shots/web-chat-project-placement/after-390.png

Before: upgrades/side-effects/shots/web-chat-project-placement/before-1280.png

After: upgrades/side-effects/shots/web-chat-project-placement/after-1280.png

Claude Builder Four opened both pairs at 390 and 1280 pixels and approved them on December 29 at 10:36 Pacific. The browser used sample data.

### 7. Multi-machine posture

Each browser uses the placement and activity fields returned by the machines that answered. An incomplete list can omit conversations on a later page.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Use a visible registered project as a fallback when a parent has yet to load. Group eligible loose helper chats under Agent work using the information already on each row. The checks cover a grandchild arriving before its parent, an existing placement, unavailable hierarchy data and conflicting information on successive pages.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Check a nested chat before and after loading its parent, then expand Agent work and find the helper by search.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts. The checks cover a grandchild arriving before its parent, an existing placement, unavailable hierarchy data and conflicting information on successive pages.

### Seen before

- **Searched:** dashboard/console/chats-model.js, dashboard/console/chats.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts.
- **Found:** A chat could appear outside its project while its parent was still loading. Reviewed helper chats could also clutter the main list when the separate hierarchy was unavailable.
- **Reused:** Use a visible registered project as a fallback when a parent has yet to load. Group eligible loose helper chats under Agent work using the information already on each row.

### Constitution check

We checked 113 standards and raised two questions about the design.

Rule 116. A parent may arrive on a later page. Using the project marker already on a visible row avoids a second request. The existing tree wins whenever it supplies a placement. An absent or unknown marker adds no project.

Rule 123. The server supplies each viewer’s own list. The fallback checks the marker against that viewer’s visible projects. It does not fetch a hidden parent or use a title to establish a relationship. Team members and guests receive no new access.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code.

The reviewer checked placement without hierarchy data and the conditions for grouping reviewed chats. The review covers the source and tests. Browser evidence is separate.

I opened the four full-page views at 390 and 1280 pixels wide. Before the change, North trail appears under Other chats. After the change, the Park project shows two conversations, including North trail. The closed Agent work section shows two conversations and preserves the unread count. The right pane on desktop remains available for the selected conversation. Labels and controls fit both widths.

The browser check used invented chats without the separate hierarchy. Loading the parent later kept one copy of North trail under the project. Opening the group, filtering for an accented name, refreshing and restoring a conversation after a reply all passed.

Before: upgrades/side-effects/shots/web-chat-project-placement/before-390.png

After: upgrades/side-effects/shots/web-chat-project-placement/after-390.png

Before: upgrades/side-effects/shots/web-chat-project-placement/before-1280.png

After: upgrades/side-effects/shots/web-chat-project-placement/after-1280.png

Claude Builder Four opened both pairs at 390 and 1280 pixels and approved them on December 29 at 10:36 Pacific. The browser used sample data.

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/chats.js. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** A chat could appear outside its project while its parent was still loading. Reviewed helper chats could also clutter the main list when the separate hierarchy was unavailable.
- **Smallest change.** Use a visible registered project as a fallback when a parent has yet to load. Group eligible loose helper chats under Agent work using the information already on each row.
- **Left out on purpose.** The list keeps the existing conversation links, permissions, read status and message history.
- **Over-block and under-block.** The list keeps the existing conversation links, permissions, read status and message history.
- **Failure.** Without a known project the list cannot infer a new placement from the name. Older servers may omit the additional information.
- **Does the server wait?** The existing timing rules stay in effect.
- **Layer and authority.** The server controls which conversations, placement fields and projects each person receives. The page uses only those rows and visible project entries. No extra lookup exposes a hidden parent to a team member or guest. Grouping gives no right to open, read or send a message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each browser uses the placement and activity fields returned by the machines that answered. An incomplete list can omit conversations on a later page.
- **External surfaces.** Projects and Agent work in the web conversation list.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Check a nested chat before and after loading its parent, then expand Agent work and find the helper by search.

### Seen before

- **Searched:** dashboard/console/chats-model.js, dashboard/console/chats.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts.
- **Found:** A chat could appear outside its project while its parent was still loading. Reviewed helper chats could also clutter the main list when the separate hierarchy was unavailable.
- **Reused:** Use a visible registered project as a fallback when a parent has yet to load. Group eligible loose helper chats under Agent work using the information already on each row.

### Constitution check

We checked 113 standards and raised two questions about the design.

Rule 116. A parent may arrive on a later page. Using the project marker already on a visible row avoids a second request. The existing tree wins whenever it supplies a placement. An absent or unknown marker adds no project.

Rule 123. The server supplies each viewer’s own list. The fallback checks the marker against that viewer’s visible projects. It does not fetch a hidden parent or use a title to establish a relationship. Team members and guests receive no new access.

### Framework generality

All engines use the same dashboard code.

## Member: Quiet Telegram chats go under Agent work

- **Harm:** The web list ignored the quiet status on older Telegram chats, leaving them mixed with conversations needing attention.
- **Smallest change:** Use the quiet status for display only. Keep unread chats, pins, projects, open conversations and questions visible.
- **Left out on purpose:** The list keeps the existing conversation links, permissions, read status and message history.

### Summary of the change

The web list ignored the quiet status on older Telegram chats, leaving them mixed with conversations needing attention. Use the quiet status for display only. Keep unread chats, pins, projects, open conversations and questions visible.

### Decision-point inventory

Use the quiet status for display only. Keep unread chats, pins, projects, open conversations and questions visible. Each browser uses the placement and activity fields returned by the machines that answered. An incomplete list can omit conversations on a later page.

### 1. Over-block

An older server can omit the quiet status. The existing rules for other agent work still apply.

### 2. Under-block

The list keeps the existing conversation links, permissions, read status and message history.

### 3. Level-of-abstraction fit

Simplest sound route: Read the existing quiet flag in the current grouping pass. A second list or a new stored setting could get out of date. Keep the visible row when pages disagree and never turn the flag into evidence of authorship.

### Framework generality

All engines use the same dashboard code.

### 4. Signal and authority

The server controls which conversations, placement fields and projects each person receives. The page uses only those rows and visible project entries. No extra lookup exposes a hidden parent to a team member or guest. Grouping gives no right to open, read or send a message. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The server decides quiet status on each list read. This page builds on project placement in the same release group.

### 6. External surfaces

Projects and Agent work in the web conversation list.

### 6b. Operator-surface quality

In Chats, expand Agent work or search for the conversation directly.

### 6c. Delight the user

Quiet conversations remain searchable. A new unread message brings a quiet chat back into view without requiring the person to open each group.

I opened the four full-page views at 390 and 1280 pixels wide. The earlier list shows five conversations together. In the revised list Garden planning and Greenhouse move into Agent work. The pin on Trail map, the question on Which trail? and the unread badge beside Seed exchange stay in view. The count and disclosure arrow fit at both widths.

The browser check used invented conversations. Opening the group revealed the quiet conversation. Clearing the quiet flag brought that row back to the ordinary list while the other quiet row stayed grouped.

Before: upgrades/side-effects/shots/web-chat-quiet-rows/before-390.png

After: upgrades/side-effects/shots/web-chat-quiet-rows/after-390.png

Before: upgrades/side-effects/shots/web-chat-quiet-rows/before-1280.png

After: upgrades/side-effects/shots/web-chat-quiet-rows/after-1280.png

Claude Builder Four opened both pairs at 390 and 1280 pixels and approved them on December 29 at 10:36 Pacific. The browser used sample data.

### 7. Multi-machine posture

Each browser uses the placement and activity fields returned by the machines that answered. An incomplete list can omit conversations on a later page.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Use the quiet status for display only. Keep unread chats, pins, projects, open conversations and questions visible. The checks cover search, new activity, conflicting pages, an older server, pins, unread indicators, questions and explicit project placement.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Use the installed list to compare the known quiet set with the expanded group. Check existing group members separately and confirm that new activity restores a visible row.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts. The checks cover search, new activity, conflicting pages, an older server, pins, unread indicators, questions and explicit project placement.

### Seen before

- **Searched:** dashboard/console/chats-model.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts.
- **Found:** The web list ignored the quiet status on older Telegram chats, leaving them mixed with conversations needing attention.
- **Reused:** Use the quiet status for display only. Keep unread chats, pins, projects, open conversations and questions visible.

### Constitution check

The review checked 113 standards and raised no findings. The quiet flag controls presentation only. The existing project, activity and permission checks remain in force.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code.

The reviewer checked that quiet status is a display hint and that unread activity and conflicting pages keep a conversation visible. The review covers the source and tests. Browser evidence is separate.

I opened the four full-page views at 390 and 1280 pixels wide. The earlier list shows five conversations together. In the revised list Garden planning and Greenhouse move into Agent work. The pin on Trail map, the question on Which trail? and the unread badge beside Seed exchange stay in view. The count and disclosure arrow fit at both widths.

The browser check used invented conversations. Opening the group revealed the quiet conversation. Clearing the quiet flag brought that row back to the ordinary list while the other quiet row stayed grouped.

Before: upgrades/side-effects/shots/web-chat-quiet-rows/before-390.png

After: upgrades/side-effects/shots/web-chat-quiet-rows/after-390.png

Before: upgrades/side-effects/shots/web-chat-quiet-rows/before-1280.png

After: upgrades/side-effects/shots/web-chat-quiet-rows/after-1280.png

Claude Builder Four opened both pairs at 390 and 1280 pixels and approved them on December 29 at 10:36 Pacific. The browser used sample data.

Tier 1. Runtime file: dashboard/console/chats-model.js. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** The web list ignored the quiet status on older Telegram chats, leaving them mixed with conversations needing attention.
- **Smallest change.** Use the quiet status for display only. Keep unread chats, pins, projects, open conversations and questions visible.
- **Left out on purpose.** The list keeps the existing conversation links, permissions, read status and message history.
- **Over-block and under-block.** The list keeps the existing conversation links, permissions, read status and message history.
- **Failure.** An older server can omit the quiet status. The existing rules for other agent work still apply.
- **Does the server wait?** The existing timing rules stay in effect.
- **Layer and authority.** The server controls which conversations, placement fields and projects each person receives. The page uses only those rows and visible project entries. No extra lookup exposes a hidden parent to a team member or guest. Grouping gives no right to open, read or send a message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each browser uses the placement and activity fields returned by the machines that answered. An incomplete list can omit conversations on a later page.
- **External surfaces.** Projects and Agent work in the web conversation list.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Use the installed list to compare the known quiet set with the expanded group. Check existing group members separately and confirm that new activity restores a visible row.

### Seen before

- **Searched:** dashboard/console/chats-model.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts.
- **Found:** The web list ignored the quiet status on older Telegram chats, leaving them mixed with conversations needing attention.
- **Reused:** Use the quiet status for display only. Keep unread chats, pins, projects, open conversations and questions visible.

### Constitution check

The review checked 113 standards and raised no findings. The quiet flag controls presentation only. The existing project, activity and permission checks remain in force.

### Framework generality

All engines use the same dashboard code.
