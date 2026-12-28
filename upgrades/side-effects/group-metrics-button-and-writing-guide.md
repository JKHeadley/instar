# Side-Effects Review — Group: a project chat opens its Metrics page, and an agent keeps its writing guide at hand

**Version / slug:** `group-metrics-button-and-writing-guide`

**Change class:** correction — corrects: observed: on 27 December 2026 the strip at the top of a project chat showed only the first app, so a second one hid the Metrics page or the page hid the app in use; on 27 December 2026 an agent could lose the reminder about the writing guide when a long conversation was shortened, and a Codex or full Claude installation could lack the guide or the line that points to it — surface: the strip at the top of a project chat in the browser and the instructions an agent reads, and its local messaging reference

1. **Harm, one per member:** (1) The chat displayed only the first available app. A second app could hide the dashboard, or the dashboard could hide the app already in use. (2) An agent could lose the reminder when a long conversation was shortened. A Codex installation could have the file without a pointer, and a full Claude installation could lack the guide.
2. **Smallest change:** (1) The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are there. On a narrow screen the app name can wrap. LIVE: on with the installation. (2) One line points to the guide for Telegram and Slack, and the agent reads the guide when it needs it. Setup and updates put it in the reference file and replace older wording in place. LIVE: on with the installation.
3. **Left out:** (1) The change gives no access and does not choose which apps belong to a project. (2) The guide gives writing advice. It changes no permission to send, starts no conversation and sends nothing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The strip of a chat keeps Open and adds Metrics | group-metrics-button-and-writing-guide.md | upgrades/side-effects/metrics-button-and-writing-guide.eli16.md |
| One line leads to the writing guide, also after a long chat was shortened | group-metrics-button-and-writing-guide.md | upgrades/side-effects/metrics-button-and-writing-guide.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one puts the Metrics page beside the app of a project chat, and one keeps the line that leads an agent to its writing guide, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the strip a revert does. For the writing guide the installed text has to be put back as well.

## Side-effects questions

1. **Over-block:** If the list of projects cannot be read, there is no new link. An app without an allowed address cannot be opened. When the mirror reports damaged feature notes, the reminder is left out.
2. **Under-block:** A project without the Metrics page keeps one button, as today. The reminder helps the agent find the guide; it cannot promise that every message is well written.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The strip gives no right that the reader did not have. The writing guide gives advice only. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The strip uses the app list of the open chat only and the same checks of an address as the first button. The guide lies in the local messaging reference beside the other sections, which stay as they are.
6. **External surfaces:** One more button at the top of a project chat in the browser; One section in the local messaging reference and one line in the instructions of an agent.
7. **Multi-machine posture:** Each browser draws the strip from the signed-in list of projects. Each installation keeps its own copy of the writing guide.
8. **Rollback cost:** revert the commit, or one member's files. The strip shows one button again. A revert alone leaves the installed writing guide in place; the section and the reminder lines of the former installation are put back by hand.

## Framework generality

The strip is the same for every engine. Both layouts for Claude and the one for Codex get the same writing guide.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The strip, joined with main, on 27 December 2026: without the repair but with the new tests 30 of 32 cases of the test file pass and exactly the two planned ones fail. With it all 674 cases of the 22 named files pass.
- The writing guide, joined with main, on 27 December 2026: without the repair but with the new tests 89 of 95 cases of the five test files pass and exactly the six planned ones fail. With it all 2808 cases of the 373 named files pass.

## 6b. Operator-surface quality

The strip of a project chat has a second button. No page changes for the writing guide.

## 6c. Delight the user

The numbers of a project are one tap away from its chat.

The pictures come from a real browser with invented content.

A project with an app of its own. Phone:

- Before: upgrades/side-effects/shots/chat-metrics/before-390.png
- After: upgrades/side-effects/shots/chat-metrics/after-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/chat-metrics/before-1280.png
- After: upgrades/side-effects/shots/chat-metrics/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The strip starts nothing. The writing guide starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The strip existed; it knew only the first app. The guide existed; the line that leads to it could get lost.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the strip; two runs for the writing guide), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, one point about who sees the strip, answered in the record of the change, Two completed runs on 27 December 2026, the first asked how the installed text comes back after a revert and that was added, the second had no findings.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/chat-metrics/before-390.png, upgrades/side-effects/shots/chat-metrics/after-390.png, upgrades/side-effects/shots/chat-metrics/before-1280.png, upgrades/side-effects/shots/chat-metrics/after-1280.png. Before, the strip shows only "Open". After, "Open" and "Metrics" stand side by side; on the phone the long app name wraps to two lines instead of being cut off. Nothing overlaps. The pictures show the dark theme at the standard text size.

## Member: A project chat opens its Metrics page beside its own app

- **Harm:** The chat displayed only the first available app. A second app could hide the dashboard, or the dashboard could hide the app already in use.
- **Smallest change:** The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap.
- **Left out on purpose:** The link needs the Metrics page and its attachment to a project; both landed before this change. This change does not grant access or change which apps are attached.

### Summary of the change

The chat displayed only the first available app. A second app could hide the dashboard, or the dashboard could hide the app already in use. The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap. The link needs the Metrics page and its attachment to a project; both landed before this change. This change does not grant access or change which apps are attached.

### Decision-point inventory

The browser uses the app list for the open conversation only. It chooses a second action by the built-in app identifier and uses the same destination checks as the first action.

### 1. Over-block

If the projects read fails there is no new link. An app without an allowed destination cannot be opened. A failed record of a tap does not stop navigation.

### 2. Under-block

The link needs the Metrics page and its attachment to a project; both landed before this change. This change does not grant access or change which apps are attached.

### 3. Level-of-abstraction fit

Simplest sound route: The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap.

### Framework generality

The same project app model serves every agent framework.

### 4. Signal and authority

The browser uses the app list for the open conversation only. It chooses a second action by the built-in app identifier and uses the same destination checks as the first action. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The browser uses the app list for the open conversation only. It chooses a second action by the built-in app identifier and uses the same destination checks as the first action.

### 6. External surfaces

The strip at the top of the project conversation in the browser.

### 6b. Operator-surface quality

The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap. The model cases put the two apps in both orders. A pending summary without a reason still says the board is loading. Only an explicit explanation from the server can establish that there has been no measurement.

### 6c. Delight the user

The dashboard stays one tap away while the existing app remains available.

Before: upgrades/side-effects/shots/chat-metrics/before-390.png

After: upgrades/side-effects/shots/chat-metrics/after-390.png

Before: upgrades/side-effects/shots/chat-metrics/before-1280.png

After: upgrades/side-effects/shots/chat-metrics/after-1280.png

The pictures show the dark theme at the standard text size. The review did not cover light colours or larger text.

### 7. Multi-machine posture

Each browser renders the signed-in project list. No machine writes an attachment.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap. The model cases put the two apps in both orders. A pending summary without a reason still says the board is loading. Only an explicit explanation from the server can establish that there has been no measurement.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. If the projects read fails there is no new link. An app without an allowed destination cannot be opened. A failed record of a tap does not stop navigation.

### Evidence pointers

tests/unit/console-project-apps-model.test.ts. The model cases put the two apps in both orders. A pending summary without a reason still says the board is loading. Only an explicit explanation from the server can establish that there has been no measurement.

### Seen before

- **Searched:** dashboard/console/projects-model.js, dashboard/console/console.css, dashboard/console/chats.js.
- **Found:** The chat displayed only the first available app. A second app could hide the dashboard, or the dashboard could hide the app already in use.
- **Differs:** The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap.

### Constitution check

The conformance review checked 113 standards and raised one team visibility point. The strip uses the authenticated project list and the key of the open conversation. It adds no project to that list. The project and app readers determine who has access under the existing owner sharing settings. A person outside that audience receives no new permission through the link. A missing project or a failed read shows no strip.

### Second-pass review

**Reviewer:** Ladder Operations.

**Verdict:** PASS on the code in 89062dea on 27 December 2026. Release only after the change that attaches the Metrics page to a project; it is on main since 27 December 2026. The pictures and the test results require separate verification.

The first review caught a misleading status after a restart. The revised strip waits for an explicit explanation from the producer before it says that a first reading is missing. The existing app remains accessible in either order. The phone review must include a long title beside both buttons.

Dashboard Makeover opened all four screenshots from 27 December, taken on the base and 89062dea with an invented Garden project. At 390 pixels the existing calendar name was clipped before the change. It now wraps to two lines and the whole name fits beside Open and Metrics. At 1280 pixels both controls fit on one line. The isolated browser followed both links and recorded the right app for each action at both widths.

Ladder Operations opened and reviewed all four screenshots and accepted them. The reviewer saw no overlap. At phone width the strip grows by about one line and both buttons stay together. At laptop width the added button leaves the title in place. The review covered the dark theme at the standard text size. Light colours and larger text were not checked. The reviewer assessed the pictures only. Dashboard Makeover checked the navigation and the recorded requests separately.

Ladder Operations compared before-390.png with after-390.png and before-1280.png with after-1280.png. The phone title wraps without covering either button. The wider title stays on one line. The picture review was accepted in 215ac522-289e-4162-96ea-0fb59162b15b.

Tier 1. Runtime file: dashboard/console/projects-model.js, dashboard/console/console.css, dashboard/console/chats.js. Test file: tests/unit/console-project-apps-model.test.ts.

- **Harm removed.** The chat displayed only the first available app. A second app could hide the dashboard, or the dashboard could hide the app already in use.
- **Smallest change.** The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap.
- **Left out on purpose.** The link needs the Metrics page and its attachment to a project; both landed before this change. This change does not grant access or change which apps are attached.
- **Over-block and under-block.** If the projects read fails there is no new link. An app without an allowed destination cannot be opened. A failed record of a tap does not stop navigation.
- **Failure.** If the projects read fails there is no new link. An app without an allowed destination cannot be opened. A failed record of a tap does not stop navigation.
- **Does the server wait?** No new polling loop or delay is added.
- **Layer and authority.** The browser uses the app list for the open conversation only. It chooses a second action by the built-in app identifier and uses the same destination checks as the first action. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each browser renders the signed-in project list. No machine writes an attachment.
- **External surfaces.** The strip at the top of the project conversation in the browser.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: In a test project with two apps open both links at phone and laptop widths. Check the destination and the recorded app for each tap.

### Seen before

- **Searched:** dashboard/console/projects-model.js, dashboard/console/console.css, dashboard/console/chats.js.
- **Found:** The chat displayed only the first available app. A second app could hide the dashboard, or the dashboard could hide the app already in use.
- **Differs:** The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap.

### Constitution check

The conformance review checked 113 standards and raised one team visibility point. The strip uses the authenticated project list and the key of the open conversation. It adds no project to that list. The project and app readers determine who has access under the existing owner sharing settings. A person outside that audience receives no new permission through the link. A missing project or a failed read shows no strip.

### Framework generality

The same project app model serves every agent framework.

## Member: A short reminder points to the messaging guide when needed

- **Harm:** An agent could lose the reminder when a long conversation was shortened. A Codex installation could have the file without a pointer, and a full Claude installation could lack the guide.
- **Smallest change:** One line points to the guide for Telegram and Slack. The agent reads the guide on demand. Setup and updates put it in the reference file and replace older wording in place.
- **Left out on purpose:** The guide gives writing advice. It does not change delivery permissions, start a conversation or send anything on its own.

### Summary of the change

One line points to the guide for Telegram and Slack. The agent reads the guide on demand. Setup and updates put it in the reference file and replace older wording in place. The reminder helps the agent find the guidance. Its presence alone cannot guarantee the quality of every message.

### Decision-point inventory

- One line points to the guide for Telegram and Slack. The agent reads the guide on demand. Setup and updates put it in the reference file and replace older wording in place.
- The reminder helps the agent find the guidance. Its presence alone cannot guarantee the quality of every message.

### 1. Over-block

The reminder helps the agent find the guidance. Its presence alone cannot guarantee the quality of every message.

### 2. Under-block

The cases cover fresh and updated files and short recovery output with and without a saved packet. Design Standards checked the installed wording and verified that repeating the installation left one guide with its neighbours intact.

### 3. Level-of-abstraction fit

Simplest sound route: One line points to the guide for Telegram and Slack. The agent reads the guide on demand. Setup and updates put it in the reference file and replace older wording in place.

### Framework generality

Each installation keeps its own copy. Both Claude layouts and Codex receive the same reference on update. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The guide is available in the local messaging reference. The guide gives writing advice. It does not change delivery permissions, start a conversation or send anything on its own.

### 6. External surfaces

The guide is available in the local messaging reference.

### 7. Multi-machine posture

Each installation keeps its own copy. Both Claude layouts and Codex receive the same reference on update.

### 8. Rollback cost

Revert the generator and update the installed copies as well. Restore the prior managed guide section and reminder lines from the preceding installation, preserving unrelated sections and local additions. A source revert alone leaves the installed wording in place.

### Conclusion

A short reminder points to the messaging guide when needed. Six cases check that the guide is installed once and the reminder survives a shortened conversation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/e2e/claude-md-reference-layout-init-lifecycle.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts, tests/unit/codex-first-rules.test.ts, tests/unit/codex-seed.test.ts, tests/unit/recovery-output-fit.test.ts. Six cases check that the guide is installed once and the reminder survives a shortened conversation.

### Seen before

The earlier behavior at 11a158300c70 was checked against the callers in the change record. An agent could lose the reminder when a long conversation was shortened. A Codex installation could have the file without a pointer, and a full Claude installation could lack the guide.

### Constitution check

Two runs checked 113 standards each on 27 December 2026. The first identified the need to restore the installed reference on rollback. The revised record addresses the managed guide and reminder lines. The second run checked all 4,904 characters with no findings.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author, reviewed the code and tests.

**Verdict:** PASS

The reminder survives shortening with and without a packet. A fresh installation and a second update keep one guide. Design Standards separately verified the delivered text and the neighbouring sections.

The reviewer checked the revised reminder under Clear replies in generated files. Long identities move the whole section into the reading limit. When the mirror reports damaged feature notes, it leaves the reminder out.

Tier 1. Runtime file: src/commands/init.ts, src/core/PostUpdateMigrator.ts, src/core/codexFirstRules.ts, src/monitoring/contextLayers/codexSeed.ts, src/scaffold/messagingGuide.ts, src/scaffold/templates.ts. Test file: tests/e2e/claude-md-reference-layout-init-lifecycle.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts, tests/unit/codex-first-rules.test.ts, tests/unit/codex-seed.test.ts, tests/unit/recovery-output-fit.test.ts.

- **Harm removed.** An agent could lose the reminder when a long conversation was shortened. A Codex installation could have the file without a pointer, and a full Claude installation could lack the guide.
- **Smallest change.** One line points to the guide for Telegram and Slack. The agent reads the guide on demand. Setup and updates put it in the reference file and replace older wording in place.
- **Left out on purpose.** The guide gives writing advice. It does not change delivery permissions, start a conversation or send anything on its own.
- **Over-block and under-block.** The reminder helps the agent find the guidance. Its presence alone cannot guarantee the quality of every message.
- **Failure.** The reminder helps the agent find the guidance. Its presence alone cannot guarantee the quality of every message.
- **Does the server wait?** Each installation keeps its own copy. Both Claude layouts and Codex receive the same reference on update.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation keeps its own copy. Both Claude layouts and Codex receive the same reference on update.
- **External surfaces.** The guide is available in the local messaging reference.
- **Rollback.** Revert the generator and update the installed copies as well. Restore the prior managed guide section and reminder lines from the preceding installation, preserving unrelated sections and local additions. A source revert alone leaves the installed wording in place.
- LIVE: on with the installation

### Seen before

The earlier behavior at 11a158300c70 was checked against the callers in the change record. An agent could lose the reminder when a long conversation was shortened. A Codex installation could have the file without a pointer, and a full Claude installation could lack the guide.

### Constitution check

Two runs checked 113 standards each on 27 December 2026. The first identified the need to restore the installed reference on rollback. The revised record addresses the managed guide and reminder lines. The second run checked all 4,904 characters with no findings.

### Framework generality

Each installation keeps its own copy. Both Claude layouts and Codex receive the same reference on update. The behavior follows the data available to each installation.
