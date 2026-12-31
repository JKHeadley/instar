# Side-Effects Review — Group: the Work page shows the next step of a project, and a new agent can say All clear

**Version / slug:** `group-next-step-in-sight-new-agent-clear`

**Change class:** capability — ladder: entry: projectMomentum

1. **Harm, one per member:** (1) Who opened a project on the Work page did not see its next step or when it was last reviewed, even when both were on record. (2) A newly set up agent showed Couldn’t check at the top right of every page from the first minute, although nothing was wrong and the welcome tour tells the same person that this place says All clear. It was seen on two new agents, on 29 and 30 December 2026.
2. **Smallest change:** (1) After the details of a project have arrived, the page reads the next step of this one project and says where the time of the last check comes from. LIVE: with the installation; compared then with one recorded review and one automatic check. (2) An agent without a test line answers off to the two questions about it, as one that has switched its test line off already does. LIVE: with the installation; looked at right after it on a newly set up agent.
3. **Left out:** (1) The schedule of projects, alerts, assignments, rules for approvals and the existing reading of all projects. (2) The page itself: if it counted not found as off, a real not found would be hidden too.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The Work page shows the next project step and its last review | group-next-step-in-sight-new-agent-clear.md | upgrades/side-effects/next-step-in-sight-new-agent-clear.eli16.md |
| A new agent no longer says that it could not check a test line it never had | group-next-step-in-sight-new-agent-clear.md | upgrades/side-effects/next-step-in-sight-new-agent-clear.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they share no file, and each one makes a page say something that a person missed until now, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the next step of a project the existing setting projectMomentum counts; none is added. For the test line no setting is added.

## Side-effects questions

1. **Over-block:** None. A slow answer leaves the details that are already there in place. None. Two questions get an answer that they did not get before.
2. **Under-block:** A time that was never recorded stays unknown. With several computers, one that never had a test line now says that nothing stopped, even if the leading one has a repair that stopped; the leading computer still names it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The step of a project is read only by its owner, with the check that exists; a member is refused, and without the unlock the answer is empty. The two answers about the test line need the same key as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The extra reading uses the way of the project details that exists, with the same check of who may read. The list of what needs the owner already treats off as nothing to do.
6. **External surfaces:** One line and one time in an opened project on the Work page; Two existing addresses answer off instead of not found where no test line was built.
7. **Multi-machine posture:** The computer that serves the Work page reads its own records; a shared step has a time only when one was recorded for it. Each computer answers for itself whether it has a test line.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the Work page shows no next step again; older readers ignore the time of a review. After a revert a new agent says again that it could not check.

## Framework generality

The Work page reads the same project records whichever agent program does the work. The answer about the test line comes from the server and is the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change 54 of 64 cases of the three test files pass and exactly the ten planned ones fail; with it all 19069 cases of 128 named files pass, 10 more are switched off in main itself.
- Without the change exactly the two planned cases of 29 fail; with it all 19088 cases of 129 named files pass, none skipped.

## 6b. Operator-surface quality

An opened project on the Work page gets one line with the step and one with the time; a long step is folded. The mark at the top right and the Machines page follow from the answer.

## 6c. Delight the user

You see where a project stands, and a new agent does not call something open that is simply switched off.

The pictures come from a real browser with invented content.

An opened project on the Work page, 390 and 1280 points wide, light and dark; the step of a project is folded, then open, then checked automatically, then absent, unknown and unreadable:

- Before: upgrades/side-effects/shots/project-review-time/before-shared-390-light.png
- After: upgrades/side-effects/shots/project-review-time/after-closed-390-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-shared-390-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-closed-390-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-shared-1280-light.png
- After: upgrades/side-effects/shots/project-review-time/after-closed-1280-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-shared-1280-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-closed-1280-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-shared-390-light.png
- After: upgrades/side-effects/shots/project-review-time/after-open-390-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-shared-390-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-open-390-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-shared-1280-light.png
- After: upgrades/side-effects/shots/project-review-time/after-open-1280-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-shared-1280-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-open-1280-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-native-390-light.png
- After: upgrades/side-effects/shots/project-review-time/after-native-390-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-native-390-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-native-390-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-native-1280-light.png
- After: upgrades/side-effects/shots/project-review-time/after-native-1280-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-native-1280-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-native-1280-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-missing-390-light.png
- After: upgrades/side-effects/shots/project-review-time/after-missing-390-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-missing-390-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-missing-390-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-missing-1280-light.png
- After: upgrades/side-effects/shots/project-review-time/after-missing-1280-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-missing-1280-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-missing-1280-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-unknown-390-light.png
- After: upgrades/side-effects/shots/project-review-time/after-unknown-390-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-unknown-390-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-unknown-390-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-unknown-1280-light.png
- After: upgrades/side-effects/shots/project-review-time/after-unknown-1280-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-unknown-1280-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-unknown-1280-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-unreadable-390-light.png
- After: upgrades/side-effects/shots/project-review-time/after-unreadable-390-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-unreadable-390-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-unreadable-390-dark.png

- Before: upgrades/side-effects/shots/project-review-time/before-unreadable-1280-light.png
- After: upgrades/side-effects/shots/project-review-time/after-unreadable-1280-light.png

- Before: upgrades/side-effects/shots/project-review-time/before-unreadable-1280-dark.png
- After: upgrades/side-effects/shots/project-review-time/after-unreadable-1280-dark.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer and no job is added. The next step of a project is read once each time it is opened; nothing repeats. The answer about the test line is fixed; nothing is read or started.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The Work page shows the next project step and its last review: Earlier landed changes: none near. Words searched: project, detail, authorized, folds, step, preview, returning, displaying.
  - A new agent no longer says that it could not check a test line it never had: Earlier landed changes: none near. Words searched: leading, steward, couldn, computer, welcome, switched, top, built.
- **Differs:** The details of a project were there with their check of the reader; now they can also answer for its next step. The answer off was there for an agent that switched its test line off; now one that never had it gives the same.

## Constitution check

Checked for each change by 31 December 2026 (one check for the next step of a project; one check for the mark of a new agent), every run completed; every point is answered in the member's record: One completed check for the next step of a project with two possible points, both answered in the record, One completed check for the mark of a new agent with three points, all answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/project-review-time/before-shared-390-light.png, upgrades/side-effects/shots/project-review-time/before-shared-390-dark.png, upgrades/side-effects/shots/project-review-time/before-shared-1280-light.png, upgrades/side-effects/shots/project-review-time/before-shared-1280-dark.png, upgrades/side-effects/shots/project-review-time/before-native-390-light.png, upgrades/side-effects/shots/project-review-time/before-native-390-dark.png, upgrades/side-effects/shots/project-review-time/before-native-1280-light.png, upgrades/side-effects/shots/project-review-time/before-native-1280-dark.png, upgrades/side-effects/shots/project-review-time/before-missing-390-light.png, upgrades/side-effects/shots/project-review-time/before-missing-390-dark.png, upgrades/side-effects/shots/project-review-time/before-missing-1280-light.png, upgrades/side-effects/shots/project-review-time/before-missing-1280-dark.png, upgrades/side-effects/shots/project-review-time/before-unknown-390-light.png, upgrades/side-effects/shots/project-review-time/before-unknown-390-dark.png, upgrades/side-effects/shots/project-review-time/before-unknown-1280-light.png, upgrades/side-effects/shots/project-review-time/before-unknown-1280-dark.png, upgrades/side-effects/shots/project-review-time/before-unreadable-390-light.png, upgrades/side-effects/shots/project-review-time/before-unreadable-390-dark.png, upgrades/side-effects/shots/project-review-time/before-unreadable-1280-light.png, upgrades/side-effects/shots/project-review-time/before-unreadable-1280-dark.png, upgrades/side-effects/shots/project-review-time/after-closed-390-light.png, upgrades/side-effects/shots/project-review-time/after-closed-390-dark.png, upgrades/side-effects/shots/project-review-time/after-closed-1280-light.png, upgrades/side-effects/shots/project-review-time/after-closed-1280-dark.png, upgrades/side-effects/shots/project-review-time/after-open-390-light.png, upgrades/side-effects/shots/project-review-time/after-open-390-dark.png, upgrades/side-effects/shots/project-review-time/after-open-1280-light.png, upgrades/side-effects/shots/project-review-time/after-open-1280-dark.png, upgrades/side-effects/shots/project-review-time/after-native-390-light.png, upgrades/side-effects/shots/project-review-time/after-native-390-dark.png, upgrades/side-effects/shots/project-review-time/after-native-1280-light.png, upgrades/side-effects/shots/project-review-time/after-native-1280-dark.png, upgrades/side-effects/shots/project-review-time/after-missing-390-light.png, upgrades/side-effects/shots/project-review-time/after-missing-390-dark.png, upgrades/side-effects/shots/project-review-time/after-missing-1280-light.png, upgrades/side-effects/shots/project-review-time/after-missing-1280-dark.png, upgrades/side-effects/shots/project-review-time/after-unknown-390-light.png, upgrades/side-effects/shots/project-review-time/after-unknown-390-dark.png, upgrades/side-effects/shots/project-review-time/after-unknown-1280-light.png, upgrades/side-effects/shots/project-review-time/after-unknown-1280-dark.png, upgrades/side-effects/shots/project-review-time/after-unreadable-390-light.png, upgrades/side-effects/shots/project-review-time/after-unreadable-390-dark.png, upgrades/side-effects/shots/project-review-time/after-unreadable-1280-light.png, upgrades/side-effects/shots/project-review-time/after-unreadable-1280-dark.png. Before, an opened project says what it is for and offers Ask for an update, but shows no step. After, a line stands between the two: a shared step, folded or open, with Reviewed and its time; a next step with Checked automatically and its time; or No next step recorded, The next step is not known, The next step could not be read. All projects in the pictures are invented.

## Member: The Work page shows the next project step and its last review

- **Harm:** The project page could leave the next step and its last review invisible even when the project had a record.
- **Smallest change:** Read one authorized project after its detail response arrives. Show the next step and identify the source of the check time.
- **Left out on purpose:** The project schedule, alerts, assignments, approval rules and the existing coverage response stay in place.

### Summary of the change

The server selects the visible project before returning a step. The page shows the step, distinguishes a review from an automatic check and folds longer text.

### Decision-point inventory

The reader must be authorized for this project. A shared review time must be valid and no later than now. The page checks that the row and session still match before displaying the result.

### 1. Over-block

A failed review read leaves the ordinary project controls available. A reader without access sees no private step.

### 2. Under-block

The server checks visibility before returning words. A neutral response has no words. A closed row discards late results.

### 3. Level-of-abstraction fit

Simplest sound route: Use the existing project detail route and watch calculation for one key. Keep disclosure of long text in the browser.

### Framework generality

The page reads the same project records for Claude Code, Codex CLI and Gemini CLI. The display is independent of the model doing the work.

### 4. Signal and authority

The existing project access checks govern the read. Only the authorized owner view receives step words. A review time conveys no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The normal project detail and the optional review can finish in either order. The page draws the review only after the detail confirms the owner view.

### 6. External surfaces

The Work page requests the opened project through its existing detail route with review=1. First contact is opening the project. The message “No next step recorded.” appears for an explicit missing step.

### 6b. Operator-surface quality

The review appears inside the opened project. Existing controls stay available while the review loads.

### 6c. Delight the user

At both widths the shared step folds into a preview. Tapping it reveals all 600 characters. On the phone the preview ends with part of a word on its own line. The dates and controls remain visible in both themes.

Before: upgrades/side-effects/shots/project-review-time/before-shared-390-light.png
After: upgrades/side-effects/shots/project-review-time/after-closed-390-light.png

Before: upgrades/side-effects/shots/project-review-time/before-shared-390-light.png
After: upgrades/side-effects/shots/project-review-time/after-open-390-light.png

Before: upgrades/side-effects/shots/project-review-time/before-native-390-light.png
After: upgrades/side-effects/shots/project-review-time/after-native-390-light.png

Before: upgrades/side-effects/shots/project-review-time/before-missing-390-light.png
After: upgrades/side-effects/shots/project-review-time/after-missing-390-light.png

Before: upgrades/side-effects/shots/project-review-time/before-unknown-390-light.png
After: upgrades/side-effects/shots/project-review-time/after-unknown-390-light.png

Before: upgrades/side-effects/shots/project-review-time/before-unreadable-390-light.png
After: upgrades/side-effects/shots/project-review-time/after-unreadable-390-light.png

Before: upgrades/side-effects/shots/project-review-time/before-shared-390-dark.png
After: upgrades/side-effects/shots/project-review-time/after-closed-390-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-shared-390-dark.png
After: upgrades/side-effects/shots/project-review-time/after-open-390-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-native-390-dark.png
After: upgrades/side-effects/shots/project-review-time/after-native-390-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-missing-390-dark.png
After: upgrades/side-effects/shots/project-review-time/after-missing-390-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-unknown-390-dark.png
After: upgrades/side-effects/shots/project-review-time/after-unknown-390-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-unreadable-390-dark.png
After: upgrades/side-effects/shots/project-review-time/after-unreadable-390-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-shared-1280-light.png
After: upgrades/side-effects/shots/project-review-time/after-closed-1280-light.png

Before: upgrades/side-effects/shots/project-review-time/before-shared-1280-light.png
After: upgrades/side-effects/shots/project-review-time/after-open-1280-light.png

Before: upgrades/side-effects/shots/project-review-time/before-native-1280-light.png
After: upgrades/side-effects/shots/project-review-time/after-native-1280-light.png

Before: upgrades/side-effects/shots/project-review-time/before-missing-1280-light.png
After: upgrades/side-effects/shots/project-review-time/after-missing-1280-light.png

Before: upgrades/side-effects/shots/project-review-time/before-unknown-1280-light.png
After: upgrades/side-effects/shots/project-review-time/after-unknown-1280-light.png

Before: upgrades/side-effects/shots/project-review-time/before-unreadable-1280-light.png
After: upgrades/side-effects/shots/project-review-time/after-unreadable-1280-light.png

Before: upgrades/side-effects/shots/project-review-time/before-shared-1280-dark.png
After: upgrades/side-effects/shots/project-review-time/after-closed-1280-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-shared-1280-dark.png
After: upgrades/side-effects/shots/project-review-time/after-open-1280-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-native-1280-dark.png
After: upgrades/side-effects/shots/project-review-time/after-native-1280-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-missing-1280-dark.png
After: upgrades/side-effects/shots/project-review-time/after-missing-1280-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-unknown-1280-dark.png
After: upgrades/side-effects/shots/project-review-time/after-unknown-1280-dark.png

Before: upgrades/side-effects/shots/project-review-time/before-unreadable-1280-dark.png
After: upgrades/side-effects/shots/project-review-time/after-unreadable-1280-dark.png

### 7. Multi-machine posture

The server serving the page uses its available records. A shared step carries a review time only when one was recorded for it. A missing time remains unknown. The browser shows the time in the local zone.

### 8. Rollback cost

Revert the commit. Older readers ignore the optional review time and the existing detail response stays available.

### Conclusion

The project page can present the recorded next step without reading a list of unrelated projects in the browser. A comparison of the project list and recorded steps found shared steps with no visible review time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A project opening initiates a bounded read. The response cannot start a job or trigger another check.

### Evidence pointers

tests/unit/console-project-milestones.test.ts, tests/integration/project-momentum-routes.test.ts, tests/e2e/project-momentum-alive.test.ts. A comparison of the project list and recorded steps found shared steps with no visible review time.

### Seen before

- **Searched:** The project detail already has an owner check. The wider coverage response includes other projects. This change uses the detail route for one project and keeps the watch inputs on the server.

### Constitution check

One run of the constitution check finished on December 30, 2026 at 21:55 Pacific. It checked 113 standards and raised two possible findings.

- **Maturation Path.** The initial draft incorrectly inferred an exemption from the fact that the display only reads records. The review uses the existing projectMomentum entry in src/data/feature-ladders.json and the existing enabled check in projectMomentumRoutes.ts. It has no separate activation switch. The test agent must show the correct step and time and refuse cross-project reads. After installation the development agent must compare the displayed time to an actual recorded review and verify that changing a step clears the previous time. Existing activation settings govern fleet availability. There is no new dark window. The existing wake count cannot prove that a date appeared on screen.
- **An Instar Agent Always Serves a Team.** This is a view of the owner's private project record. A step can contain free text from work outside the shared conversation. Section 7 of the project registry design and the existing detail route reserve that text for the owner. The review uses the same check before returning a single visible project's words. There is no separate signed grant for this field in that route. A member receives a refusal and a neutral bearer gets no text. A PIN that expires while reading causes a refusal. If the PIN was already expired on entry and the bearer is valid, the result is neutral. A scoped dashboard session has its own lifetime.

### Second-pass review

**Reviewer:** Dashboard Makeover, independent of the builder.

**Verdict:** PASS for the code and the pictures.

The reviewer checked how the server selects one visible project for the signed-in reader. The browser waits for the existing detail response before requesting the review. Locking clears the displayed words and invalidates a late response. A PIN that expires during the read gets a refusal. An already expired PIN with an otherwise valid agent bearer receives the neutral empty answer. A separate dashboard sign-in has its own lifetime.

All 44 pictures were opened by the reviewer on December 30, 2026 at 21:53:20 Pacific. The reviewer compared the original shared row with both the folded and expanded step. Dates, controls and text remained visible at 390 and 1280 pixels in light and dark themes. The preview cuts a word and leaves one letter with the ellipsis on the last phone line. The reviewer suggested ending at a word boundary as an optional improvement.

Project Momentum separately verified that tapping the preview reveals the exact 600 characters. Some rows measured up to four pixels wider internally. Neither page width required horizontal scrolling. These were invented examples rendered in a browser. The independent review covered the pictures and source, without repeating the interaction.

- upgrades/side-effects/shots/project-review-time/after-closed-1280-dark.png
- upgrades/side-effects/shots/project-review-time/after-closed-1280-light.png
- upgrades/side-effects/shots/project-review-time/after-closed-390-dark.png
- upgrades/side-effects/shots/project-review-time/after-closed-390-light.png
- upgrades/side-effects/shots/project-review-time/after-missing-1280-dark.png
- upgrades/side-effects/shots/project-review-time/after-missing-1280-light.png
- upgrades/side-effects/shots/project-review-time/after-missing-390-dark.png
- upgrades/side-effects/shots/project-review-time/after-missing-390-light.png
- upgrades/side-effects/shots/project-review-time/after-native-1280-dark.png
- upgrades/side-effects/shots/project-review-time/after-native-1280-light.png
- upgrades/side-effects/shots/project-review-time/after-native-390-dark.png
- upgrades/side-effects/shots/project-review-time/after-native-390-light.png
- upgrades/side-effects/shots/project-review-time/after-open-1280-dark.png
- upgrades/side-effects/shots/project-review-time/after-open-1280-light.png
- upgrades/side-effects/shots/project-review-time/after-open-390-dark.png
- upgrades/side-effects/shots/project-review-time/after-open-390-light.png
- upgrades/side-effects/shots/project-review-time/after-unknown-1280-dark.png
- upgrades/side-effects/shots/project-review-time/after-unknown-1280-light.png
- upgrades/side-effects/shots/project-review-time/after-unknown-390-dark.png
- upgrades/side-effects/shots/project-review-time/after-unknown-390-light.png
- upgrades/side-effects/shots/project-review-time/after-unreadable-1280-dark.png
- upgrades/side-effects/shots/project-review-time/after-unreadable-1280-light.png
- upgrades/side-effects/shots/project-review-time/after-unreadable-390-dark.png
- upgrades/side-effects/shots/project-review-time/after-unreadable-390-light.png
- upgrades/side-effects/shots/project-review-time/before-missing-1280-dark.png
- upgrades/side-effects/shots/project-review-time/before-missing-1280-light.png
- upgrades/side-effects/shots/project-review-time/before-missing-390-dark.png
- upgrades/side-effects/shots/project-review-time/before-missing-390-light.png
- upgrades/side-effects/shots/project-review-time/before-native-1280-dark.png
- upgrades/side-effects/shots/project-review-time/before-native-1280-light.png
- upgrades/side-effects/shots/project-review-time/before-native-390-dark.png
- upgrades/side-effects/shots/project-review-time/before-native-390-light.png
- upgrades/side-effects/shots/project-review-time/before-shared-1280-dark.png
- upgrades/side-effects/shots/project-review-time/before-shared-1280-light.png
- upgrades/side-effects/shots/project-review-time/before-shared-390-dark.png
- upgrades/side-effects/shots/project-review-time/before-shared-390-light.png
- upgrades/side-effects/shots/project-review-time/before-unknown-1280-dark.png
- upgrades/side-effects/shots/project-review-time/before-unknown-1280-light.png
- upgrades/side-effects/shots/project-review-time/before-unknown-390-dark.png
- upgrades/side-effects/shots/project-review-time/before-unknown-390-light.png
- upgrades/side-effects/shots/project-review-time/before-unreadable-1280-dark.png
- upgrades/side-effects/shots/project-review-time/before-unreadable-1280-light.png
- upgrades/side-effects/shots/project-review-time/before-unreadable-390-dark.png
- upgrades/side-effects/shots/project-review-time/before-unreadable-390-light.png

The single-project lifecycle case checks the review read with the project registry and shared records. The separate continuation lifecycle covers wake behavior, which this change leaves untouched.

Dashboard Makeover compared the final revision with the pictured version and confirmed all 44 images remain valid. Only the project detail route changed. The reviewer checked that shared steps supply validated words, native steps reference a node, and missing or unreadable records have no step.

Tier 1. Runtime file: dashboard/console/projects.js, src/server/projectMomentumRoutes.ts, src/server/projectMomentumStopgapRoutes.ts, src/server/projectMomentumWatch.ts. Test file: tests/unit/console-project-milestones.test.ts, tests/integration/project-momentum-routes.test.ts, tests/e2e/project-momentum-alive.test.ts.

- **Harm removed.** The project page could leave the next step and its last review invisible even when the project had a record.
- **Smallest change.** Read one authorized project after its detail response arrives. Show the next step and identify the source of the check time.
- **Left out on purpose.** The project schedule, alerts, assignments, approval rules and the existing coverage response stay in place.
- **Over-block and under-block.** A slow response leaves existing detail available. The extra read grants no permission to change the project.
- **Failure.** An absent answer, a missing step and a failed read have separate text. A lock clears the displayed review and invalidates pending replies.
- **Does the server wait?** Only the requested project is assessed for this read. There is no external service call or new timer.
- **Layer and authority.** The existing project access checks govern the read. Only the authorized owner view receives step words. A review time conveys no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The server serving the page uses its available records. A shared step carries a review time only when one was recorded for it. A missing time remains unknown. The browser shows the time in the local zone.
- **External surfaces.** The Work page requests the opened project through its existing detail route with review=1. First contact is opening the project. The message “No next step recorded.” appears for an explicit missing step.
- **Rollback.** Revert the commit. Older readers ignore the optional review time and the existing detail response stays available.
- LIVE: To be looked at after the installation: compare a reviewed shared step and an automatic assessment with the expanded Work rows on the running server. Verify an absent review time stays unknown.

### Seen before

- **Searched:** The project detail already has an owner check. The wider coverage response includes other projects. This change uses the detail route for one project and keeps the watch inputs on the server.

### Constitution check

One run of the constitution check finished on December 30, 2026 at 21:55 Pacific. It checked 113 standards and raised two possible findings.

- **Maturation Path.** The initial draft incorrectly inferred an exemption from the fact that the display only reads records. The review uses the existing projectMomentum entry in src/data/feature-ladders.json and the existing enabled check in projectMomentumRoutes.ts. It has no separate activation switch. The test agent must show the correct step and time and refuse cross-project reads. After installation the development agent must compare the displayed time to an actual recorded review and verify that changing a step clears the previous time. Existing activation settings govern fleet availability. There is no new dark window. The existing wake count cannot prove that a date appeared on screen.
- **An Instar Agent Always Serves a Team.** This is a view of the owner's private project record. A step can contain free text from work outside the shared conversation. Section 7 of the project registry design and the existing detail route reserve that text for the owner. The review uses the same check before returning a single visible project's words. There is no separate signed grant for this field in that route. A member receives a refusal and a neutral bearer gets no text. A PIN that expires while reading causes a refusal. If the PIN was already expired on entry and the bearer is valid, the result is neutral. A scoped dashboard session has its own lifetime.

### Framework generality

The page reads the same project records for Claude Code, Codex CLI and Gemini CLI. The display is independent of the model doing the work.

## Member: A new agent no longer says that it could not check a test line it never had

- **Harm:** a newly set up agent showed “Couldn’t check” at the top right of every page, from the first minute. The welcome tour tells the same person that this place says “All clear”. It was seen on two new agents, on 29 and 30 December 2026. By the code it concerns every agent without a test line, which is every ordinary one.
- **Smallest change:** one line in the server. An agent without a test line now answers “off” to the two questions about it, as an agent that has switched its test line off already does.
- **Left out on purpose:** the page itself. It could have counted “not found” as off, but then a real “not found” would have been hidden too.

### Summary of the change

src/server/routes.ts registers the routes of the test line only when it was built. Where it was not, the two reading routes are now registered with the answer 503 and `line-steward-off`. The writing routes stay 404 there.

### Decision-point inventory

None. Whether a test line was built is a fact of the start of the server, not a judgment (invariant).

### 1. Over-block

None. Both questions still ask for the agent’s key, and nothing that worked before is refused.

### 2. Under-block

On an owner’s second computer without a test line, a stopped repair on the leading computer is not named, where “couldn’t check” stood before. The leading computer names it. A computer with a switched-off test line behaves the same today.

### 3. Level-of-abstraction fit

Simplest sound route: the server, because it knows whether it has a test line. The page would have to guess it from a missing answer.

### Framework generality

The answer comes from the agent’s own server. It is the same whichever program runs a session.

### 4. Signal and authority

No decision changes. The two answers need the same key as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Another computer that asks the leading one for its test line takes only a good answer, so 404 and 503 are the same to it.

### 6. External surfaces

Two existing addresses, `GET /local-verify/skew` and `GET /local-verify/out-of-line`, answer 503 with `line-steward-off` instead of 404 where no test line was built. The mark at the top right and the Machines page follow from it.

### 7. Multi-machine posture

Each computer answers for itself, and no record is kept. Known limit: with several computers, one that never had a test line said “couldn’t check” before. Now it says “nothing stopped”, even if the leading one has a repair that stopped. A computer with its test line switched off already says that today. The leading computer itself still names the stopped repair.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A new person should not meet a warning about something they never had. To be looked at after the installation, on a newly set up agent: the top right says “All clear”, and the list of what needs the owner reports that it is complete. The session that found the fault on a new agent has taken on this look, right after the installation planned for 3 January 2027. No new agent has run this change yet.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts nothing and repeats nothing.

### Evidence pointers

tests/integration/line-steward-routes.test.ts, tests/e2e/needs-read-alive.test.ts. To be looked at after the installation, on a newly set up agent: the top right says “All clear”, and the list of what needs the owner reports that it is complete. The session that found the fault on a new agent has taken on this look, right after the installation planned for 3 January 2027. No new agent has run this change yet.

### Seen before

- **The answer “off”** is in use today for an agent that has switched its test line off. This change gives the same answer where the test line was never built.
- **The list** already treats “off” as nothing to do for every source. It is not changed.

### Constitution check

The check was completed in one run on this record on 30 December 2026, against 113 standards. The run named three points; all are answered here. The text on the limit with several computers was made more exact after the run.

- **“All clear” although the leading computer may have a stopped repair.** The answer says only what this computer knows: it has no test line. That is a fact of its start. The leading computer has the record of the repair and goes on naming it. “Couldn’t check” on the other computer did not name it either: it stood there always, with trouble and without.
- **Two computers of one agent can say different things.** True, and named as a limit. A computer whose test line is switched off already answers so today, and this change follows that answer. It concerns only owners with a test line on one of several computers. An agent on one computer, which is what every new person has, is not touched by it.
- **The look at a real new agent comes after the installation.** It cannot come before. The session that found the fault on a new agent has taken it on, with the day named in the text. Before that, a test starts a whole server without a test line and reads the complete list.

### Second-pass review

**Reviewer:** Machine Stewardship, a session that did not write the change, read the difference on 30 December 2026.

**Verdict:** CODE PASS on 30 December 2026 on head 0e3058a6ca874e50a02b6297da709e8fc2a80979.

1. “Off” becomes “nothing stopped”; a real “not found” stays “cannot tell”, as before. So the list and the Machines page both turn right without a change to a page.
2. The new answer exists only where no test line was built, and only for the two reading addresses. The writing addresses stay “not found”. Without the key both are refused.
3. Known limit, not blocking; a computer with a switched-off test line behaves so already: with several computers, one without a test line says “nothing stopped” although the leading one may have a stopped repair.
4. The reviewer read the difference, the two places of the page that use the answer, and every place in the program that names the two addresses. The reviewer did not run the tests.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/line-steward-routes.test.ts, tests/e2e/needs-read-alive.test.ts.

- **Harm removed.** A newly set up agent showed “Couldn’t check” at the top right of every page, from the first minute. The welcome tour tells the same person that this place says “All clear”. It was seen on two new agents, on 29 and 30 December 2026. By the code it concerns every agent without a test line, which is every ordinary one.
- **Smallest change.** One line in the server. An agent without a test line now answers “off” to the two questions about it, as an agent that has switched its test line off already does.
- **Left out on purpose.** The page itself. It could have counted “not found” as off, but then a real “not found” would have been hidden too.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked or let through. Two questions get an answer that they did not get before.
- **Failure.** The answer cannot fail by itself. If the server does not answer at all, the page still says “Couldn’t check”.
- **Does the server wait?** No. The answer is fixed: nothing is read, started or asked of another computer.
- **Layer and authority.** No decision changes. The two answers need the same key as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer answers for itself, and no record is kept. Known limit: with several computers, one that never had a test line said “couldn’t check” before. Now it says “nothing stopped”, even if the leading one has a repair that stopped. A computer with its test line switched off already says that today. The leading computer itself still names the stopped repair.
- **External surfaces.** Two existing addresses, `GET /local-verify/skew` and `GET /local-verify/out-of-line`, answer 503 with `line-steward-off` instead of 404 where no test line was built. The mark at the top right and the Machines page follow from it.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **The answer “off”** is in use today for an agent that has switched its test line off. This change gives the same answer where the test line was never built.
- **The list** already treats “off” as nothing to do for every source. It is not changed.

### Constitution check

The check was completed in one run on this record on 30 December 2026, against 113 standards. The run named three points; all are answered here. The text on the limit with several computers was made more exact after the run.

- **“All clear” although the leading computer may have a stopped repair.** The answer says only what this computer knows: it has no test line. That is a fact of its start. The leading computer has the record of the repair and goes on naming it. “Couldn’t check” on the other computer did not name it either: it stood there always, with trouble and without.
- **Two computers of one agent can say different things.** True, and named as a limit. A computer whose test line is switched off already answers so today, and this change follows that answer. It concerns only owners with a test line on one of several computers. An agent on one computer, which is what every new person has, is not touched by it.
- **The look at a real new agent comes after the installation.** It cannot come before. The session that found the fault on a new agent has taken it on, with the day named in the text. Before that, a test starts a whole server without a test line and reads the complete list.

### Framework generality

The answer comes from the agent’s own server. It is the same whichever program runs a session.
