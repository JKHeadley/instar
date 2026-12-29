# Side-Effects Review — Group: the tree of conversations is complete at any size, and one browser test waits

**Version / slug:** `group-complete-tree-and-waiting-browser-test`

**Change class:** correction — corrects: observed: on 28 December 2026 a trial of the code with 401 invented chats gave a tree that called itself incomplete and an empty list of chats without a project, and so did 21 chats in one place, and on 28 December 2026 one browser test was red in two hourly runs of main in a row and green in the next, with the same page in all three — surface: the tree of conversations that the phone of the owner and the dashboard read, and the test runs of the program

1. **Harm, one per member:** (1) The server gave the tree of projects, groups and chats as complete only up to 400 chats, and only up to 20 in one place. Above that the apps rightly keep their plain list, so whoever has the most chats never got the tree. (2) One browser test ended a sign-in right after opening the page. On a slow computer the page had not counted its saved messages yet, so the test failed although the page was right.
2. **Smallest change:** (1) The server reads the whole tree once and hands it out in pages of at most 400 rows. One new field says which pages belong together. LIVE: on with the installation; an app that reads one page goes on as today. (2) Six lines in that test: before it ends the sign-in, it waits until the open page has counted its saved messages itself. LIVE: tests only, nothing is installed.
3. **Left out:** (1) Who may read the tree, what counts as a project or a group, the depth of four levels, and every screen stay as they are. (2) The page. If a sign-in ends in the first moment after the page opens, its lock screen does not say that saved messages wait; they are kept and sent all the same.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The tree of conversations is complete at any size | group-complete-tree-and-waiting-browser-test.md | upgrades/side-effects/complete-tree-and-waiting-browser-test.eli16.md |
| The lock screen test waits until the page has counted | group-complete-tree-and-waiting-browser-test.md | upgrades/side-effects/complete-tree-and-waiting-browser-test.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets an app read the whole tree of chats, and one takes a chance failure out of the test runs of the same conversations, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the tree a revert does. For the browser test a revert does.

## Side-effects questions

1. **Over-block:** The tree is held for at most two minutes after its first page. A chat that arrives in that time is in the next reading. None. No check is weaker and one is added.
2. **Under-block:** A chat deeper than four levels, or one whose place is not certain, still makes the answer say that it is not complete. A sign-in that ends before the first answer was met by chance until now, and is no longer met. A page that never counts still fails the case after twenty seconds.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added. Only the owner reads the tree, and the rights are asked again on every page. None is touched. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the next page cannot be given, the answer says to start again, and the app keeps the list it has until then. The other cases of the file do not change.
6. **External surfaces:** The answer of the tree has one new field, only when there is more than one page; None for the browser test.
7. **Multi-machine posture:** The computer that is asked reads its own copy and holds it for its own later pages. Another computer does not know the mark and says to start again. Tests only; no machine stores or shares anything.
8. **Rollback cost:** revert the commit, or one member's files. The tree ends at 400 chats again; nothing is stored. The test can fail on a slow computer again.

## Framework generality

The tree is built in the server, the same for every engine. The test is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The tree, joined with main, on 28 December 2026: without the change but with the new tests exactly the six planned cases of 88 fail. With it all 860 cases of 80 files pass, none skipped.
- The browser test, on 28 December 2026, with the first answer of the server held back for three seconds: without the change exactly the planned case of 8 fails, with it all 8 pass. The change with the tests around it is green in 674 cases of 14 files.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats by itself; an app asks for a page when it needs one. Nothing repeats; the wait ends after twenty seconds.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The pages of the other lists were held for two minutes already; the tree had one page only. The case looked into the store already, but never asked whether the page had counted.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the tree; one run for the browser test), every run completed; every point is answered in the member's record: One completed run for the tree on 28 December 2026 with eight possible points; all are answered in its record, One run for the browser test with three remarks; all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The tree of conversations is complete at any size

- **Harm:** The owner's phone and the dashboard can show all chats as a tree: projects, groups, and chats that belong to neither. The server gave that tree as complete only up to 400 chats, and only up to 20 in one place. Above that it said "not complete", and the apps then rightly keep their plain list. So the people with the most chats, who need the tree most, could never get it.
- **Smallest change:** the server reads the whole tree once and hands it out in pages of at most 400 rows. No limit was raised. The simplest way that holds: the same address, the same mark for the next page, one new field that says which pages belong together.
- **Left out on purpose:** who may read the tree, what counts as a project or a group, the depth of four levels, the older list of groups in the same answer with its limits, and every screen.

### Summary of the change

conversationGraphRead.ts: the tree is read once, held in memory for at most two minutes and eight readings, and cut into pages; the older list keeps to its limits. conversationGraph.ts: the internal key of a chat is written faster, with the same result.

### Decision-point inventory

None. All of it follows fixed rules.

### 1. Over-block

If the rights to one chat change while the pages are read, the whole reading starts again, also for the chats that are not concerned.

### 2. Under-block

None was found. The rights are asked for every chat of the tree on every page.

### 3. Level-of-abstraction fit

Simplest sound route: the reading of the tree, because it already decides what a reader may see and holds the pages of the other lists.

### Framework generality

No framework difference. The tree is built in the server, the same for claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

No change. Only the owner reads the tree, as before. A later page is given only to the same reader with the same rights, and every chat the tree was built from is asked for again. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment of a model is involved.

### 5. Interactions

The pages of the other lists stay as they are. The mark for the next page is signed in the same way.

### 6. External surfaces

The answer of the tree has one new field, placementRevision, and only when there is more than one page. The fields for the projects and groups now stand on every page. No new address, no new setting.

### 7. Multi-machine posture

The computer that is asked reads the tree from its own copy of the groups, as before, and holds it for its own later pages. If the next page is asked of another computer, that one does not know the mark and says "start again"; the app then reads from its first page.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The server gives the complete tree at any size, and nobody sees more than before. To be looked at after the installation: after it, when the tree can be read on our own agent, the session that built it reads all pages once and compares the chats with the list of conversations: each chat once, none missing. It opens the tree in the dashboard and in one app, once they read all pages, and looks whether a chat of a later page stands in its place there. It also notes the time of the first page.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. What is held is given up after two minutes or when eight newer ones came.

### Evidence pointers

tests/unit/conversation-graph-tree.test.ts, tests/unit/conversation-graph.test.ts, tests/integration/conversation-graph-tree-device.test.ts. To be looked at after the installation: after it, when the tree can be read on our own agent, the session that built it reads all pages once and compares the chats with the list of conversations: each chat once, none missing. It opens the tree in the dashboard and in one app, once they read all pages, and looks whether a chat of a later page stands in its place there. It also notes the time of the first page.

### Seen before

- **Searched:** where the tree is cut, what the apps do with a tree that calls itself incomplete, and how the pages of the other lists are held.
- **Found:** two limits stood in the way, 400 rows in all and 20 in one place, and a third: a tree with more than one page of groups was never complete.
- **Also found:** the older list in the same answer could hold more than its 400 rows when there were many groups. It keeps to them now: a page names at most fifty groups, and its pages together name every one.
- **Honest limit:** a chat that lies deeper than four levels, or one whose place is not certain, still makes the answer say "not complete", as before.

### Constitution check

One completed run on the final record on 28 December 2026 at 20:58 Pacific, 113 standards, eight possible points, all answered here:

- **Two minutes and eight readings are fixed numbers (Judgment Within Floors):** the two minutes are the time that the pages of the other lists already have. Eight is a ceiling for memory. Whoever is slower starts again at the first page; nothing is lost.
- **Four levels stay the limit (Judgment Within Floors):** not touched by this change. A deeper tree still says that it is not complete, as before, and never hides that.
- **A page holds at most 400 rows (Judgment Within Floors):** the number stood there before and is what the apps already read at once. It no longer limits the tree, only how much comes in one answer.
- **After two refusals an app waits (Judgment Within Floors):** this is a rule for the apps, not for the server. It keeps an app from asking again and again; the next ordinary refresh comes by itself soon after.
- **One reading has no ceiling of its own (Bounded Blast Radius):** right, it grows with the number of chats. It holds names, keys and counts of chats, never their messages, for at most two minutes, eight at a time, and only the owner can ask for one. A ceiling on the chats is the fault that this change repairs.
- **One look by hand is no steady measure (Observability):** every answer says itself whether the tree is complete, and a refused page says why. No further counter is added.
- **The apps read all pages only later (Live-User-Channel Proof Before Done):** true. This change makes the server able to give the whole tree; an app that reads one page goes on as today. The look opens the tree in the dashboard and in one app as soon as they read all pages.
- **The older list cannot name more than 400 groups on one page (Verify the State, Not Its Symbol):** a real finding about the wording. A page of that list names at most fifty groups, and its pages together name every one. The record says so now.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the full difference on 28 December 2026, and the correction after it.

**Verdict:** PASS

1. The first reading found that a later page asked the rights only for its own rows. The name of a group's project and its counts can come from a chat on an earlier page. The rights are now asked for every chat the tree was built from, and a case hides just such a chat.
2. It found that the older list in the same answer could hold more than 400 rows. Every group has its place first now, and what is left goes to the chats, so no group is skipped and the limit holds.
3. It asked to take a sentence out of the guide that spoke of one request. That is done.

Tier 1. Runtime file: src/core/conversationGraphRead.ts, src/core/conversationGraph.ts. Test file: tests/unit/conversation-graph-tree.test.ts, tests/unit/conversation-graph.test.ts, tests/integration/conversation-graph-tree-device.test.ts.

- **Harm removed.** The owner's phone and the dashboard can show all chats as a tree: projects, groups, and chats that belong to neither. The server gave that tree as complete only up to 400 chats, and only up to 20 in one place. Above that it said "not complete", and the apps then rightly keep their plain list. So the people with the most chats, who need the tree most, could never get it.
- **Smallest change.** The server reads the whole tree once and hands it out in pages of at most 400 rows. No limit was raised. The simplest way that holds: the same address, the same mark for the next page, one new field that says which pages belong together.
- **Left out on purpose.** Who may read the tree, what counts as a project or a group, the depth of four levels, the older list of groups in the same answer with its limits, and every screen.
- **Over-block and under-block.** The tree is held for at most two minutes after its first page. A chat that arrives in that time is in the next reading.
- **Failure.** If the next page cannot be given, the answer says "start again", and the app keeps the list it has until then.
- **Does the server wait?** The first page reads the whole tree, a little faster than before with the same number of chats. The later pages are cut from it.
- **Layer and authority.** No change. Only the owner reads the tree, as before. A later page is given only to the same reader with the same rights, and every chat the tree was built from is asked for again. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that is asked reads the tree from its own copy of the groups, as before, and holds it for its own later pages. If the next page is asked of another computer, that one does not know the mark and says "start again"; the app then reads from its first page.
- **External surfaces.** The answer of the tree has one new field, placementRevision, and only when there is more than one page. The fields for the projects and groups now stand on every page. No new address, no new setting.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation; an app that reads only one page goes on as today

### Seen before

- **Searched:** where the tree is cut, what the apps do with a tree that calls itself incomplete, and how the pages of the other lists are held.
- **Found:** two limits stood in the way, 400 rows in all and 20 in one place, and a third: a tree with more than one page of groups was never complete.
- **Also found:** the older list in the same answer could hold more than its 400 rows when there were many groups. It keeps to them now: a page names at most fifty groups, and its pages together name every one.
- **Honest limit:** a chat that lies deeper than four levels, or one whose place is not certain, still makes the answer say "not complete", as before.

### Constitution check

One completed run on the final record on 28 December 2026 at 20:58 Pacific, 113 standards, eight possible points, all answered here:

- **Two minutes and eight readings are fixed numbers (Judgment Within Floors):** the two minutes are the time that the pages of the other lists already have. Eight is a ceiling for memory. Whoever is slower starts again at the first page; nothing is lost.
- **Four levels stay the limit (Judgment Within Floors):** not touched by this change. A deeper tree still says that it is not complete, as before, and never hides that.
- **A page holds at most 400 rows (Judgment Within Floors):** the number stood there before and is what the apps already read at once. It no longer limits the tree, only how much comes in one answer.
- **After two refusals an app waits (Judgment Within Floors):** this is a rule for the apps, not for the server. It keeps an app from asking again and again; the next ordinary refresh comes by itself soon after.
- **One reading has no ceiling of its own (Bounded Blast Radius):** right, it grows with the number of chats. It holds names, keys and counts of chats, never their messages, for at most two minutes, eight at a time, and only the owner can ask for one. A ceiling on the chats is the fault that this change repairs.
- **One look by hand is no steady measure (Observability):** every answer says itself whether the tree is complete, and a refused page says why. No further counter is added.
- **The apps read all pages only later (Live-User-Channel Proof Before Done):** true. This change makes the server able to give the whole tree; an app that reads one page goes on as today. The look opens the tree in the dashboard and in one app as soon as they read all pages.
- **The older list cannot name more than 400 groups on one page (Verify the State, Not Its Symbol):** a real finding about the wording. A page of that list names at most fifty groups, and its pages together name every one. The record says so now.

### Framework generality

No framework difference. The tree is built in the server, the same for claude-code, codex-cli, gemini-cli and any other framework.

## Member: The lock screen test waits until the page has counted

### Three questions

1. **Harm removed, and how often:** on 28 December 2026 one browser test was red in two hourly runs of main in a row and green in the next one, although the page it tests was the same. It was red once more in a run of our own on the same day.
2. **Smallest change:** six lines in that test: before it ends the sign-in, it waits until the open page has counted its saved messages itself.
3. **Left out on purpose:** the page. If a sign-in ends in the first moment after the page opens, its lock screen does not say that saved messages wait. They are kept and sent all the same, and nobody has reported it.

### What is known and what is inferred

- Known: the missing hint in that first moment stays. The test covers a page that has had its first answer from the server.

### What changes

- `tests/e2e/web-chat-durable-outbox-alive.test.ts`: one more wait and one more check in an existing case.

### 1. Over-block

None. No assertion is weaker; one is added.

### 2. Under-block

A sign-in that ends before the first answer was met by chance until now, and is no longer met. A page that never counts its saved messages fails this case after twenty seconds, as it should.

### 3. Level-of-abstraction fit

In the test. The page counts correctly as soon as the server has answered once.

### 4. Signal vs authority compliance

None is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

None. The other cases of the file do not change.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: this case is red only when the page is wrong. Ruled out: a second try, which would hide a real fault. Guard: with a first answer held back for three seconds the case fails without the wait and passes with it.

### 7. Multi-machine posture
machine-local BY DESIGN: Tests only. No agent stores or shares anything.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the case, the program that keeps unsent messages, and the lock screen of the page
- **Found:** the lock screen repeats a count that exists only after the first answer from the server
- **Differs:** the case already looked into the store itself, but never asked whether the page had counted

### Constitution check

One run on 28 December 2026 checked this text against every rule and had three remarks. First, "no case is left out" was too much: a sign-in that ends before the first answer was met by chance and is no longer met. It is now named under what is missed. Second, the wait looks every 50 milliseconds and ends after twenty seconds: it is the form every other wait in this file has, inside a browser of the test's own. Third, twenty seconds: also the limit of the waits beside it, far above the moment one local answer takes, and a sixth of the time the whole case may last.

### Second-pass review

**Reviewer:** Codex Builder One (non-author) read the change and both proof heads on 28 December 2026 before the seal. CODE PASS: both checks stay, the one in the store and the one of the page. One limit is named at the reader's word: a page that has had no answer yet still misses the hint.
