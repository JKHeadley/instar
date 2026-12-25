# Side-Effects Review — Group: requests show at once, and one false report less

**Version / slug:** `group-requests-show-at-once-and-one-false-report-less`

**Change class:** correction — corrects: observed: on 25 December 2026 the Needs you list, opened while it was loading, hid all five requests through two good answers at 390 and at 1280 pixels, and one machine had 117 entries since 20 November 2026 about misplaced work copies although most of them lay inside an agent home (d9f83039) — surface: the Needs you list and the list of open points

1. **Harm, one per member:** (1) Opening the Needs you list before its first answer arrived left it at “Checking what needs you…”. On 25 December 2026 the server answered twice with five requests, and the list showed none of them. (2) At every start the server looks for copies of the source code that lie outside every agent home, but it accepted only one folder of a home. Our own build skill uses another folder of the same home, so nearly every start made a new entry in the list of open points: 117 since 20 November, 37 of them still open.
2. **Smallest change:** (1) A focused button is protected against a refresh only when the list already has a good answer to show. (2) A copy that lies anywhere inside an agent home is in its place.
3. **Left out:** (1) the words of the requests, where they lead, how often the list reads, and the server; (2) the entries that exist already, the place where new copies are made, and the clean-up of old copies.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A request you are using stays in place during a refresh | group-requests-show-at-once-and-one-false-report-less.md | upgrades/side-effects/requests-show-at-once-and-one-false-report-less.eli16.md |
| A copy outside every agent home is still reported | group-requests-show-at-once-and-one-false-report-less.md | upgrades/side-effects/requests-show-at-once-and-one-false-report-less.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both correct what the owner sees in a list of open points, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing is refused by either member.
2. **Under-block:** a copy in an unusual folder of an agent home is not reported; it is not in danger there. After the first good answer the list protects a focused button as before.
3. **Level of abstraction:** each repair is one condition in the place that decided wrongly: the refresh of the list, and the list of accepted folders.
4. **Signal vs authority:** no member gains authority. Showing a request never answers it, and the detector only reports. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file.
6. **External surfaces:** the dashboard list, and fewer entries in the list of open points.
7. **Multi-machine posture:** machine-local by design, as in the members' records: each browser uses the page it loaded, and each machine looks at its own folders.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

Neither member branches on the program a session runs; claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no request, timer, retry or message is added; one repeating entry ends.

## Tests

- Needs you: without the change 22 of 23 cases of the changed test file pass and exactly the planned one fails; with it all 56 cases of the three test files that name the changed file pass, none skipped.
- Work copies: a test makes copies in two other folders of an agent home and one beside the home, with a name that begins alike; exactly the one beside it is reported.

## 6b. Operator-surface quality

The open requests appear with the first good answer. No new button and no new words.

## 6c. Delight the user

Whoever opens the list quickly sees the requests as soon as they arrive. The pictures show the real list with sample data at 390 pixels.

Before: upgrades/side-effects/shots/needs-first-read/before-390.png
After: upgrades/side-effects/shots/needs-first-read/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It ends a repeating entry and adds no loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place that decided wrongly.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, both runs completed; each named one possible point, and both are answered in the member's record: the focus moves to the heading of the list when Try again is replaced, as before; and the whole home is the safe place, because the approved description draws the line at the edge of the home.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Ladder Operations, with the member):** before-390.png shows “Checking what needs you…” with nothing under it; after-390.png shows the count of five, three requests and a button for the other two. Both use sample data.

## Member: Needs you shows its requests when opened early

- Harm and count: at each width Studio 1.3.2533 returned five requests twice on 25 December 2026. Zero appeared after opening the list early. Opening it after loading showed all five when expanded.
- Smallest change: protect a focused action during a refresh only when the list already has a successful answer.
- Left out: request wording, destinations, refresh timing and the server. The browser continues to show one Open details link for each of the five projects.

### Decision points

The first load uses the same function as a background refresh. Opening shifts focus to Hide. With no answer yet there is no displayed request to preserve. Once a successful answer exists, refreshing still leaves a focused link, button or group alone. A failed first read shows the error and Try again. The next scheduled check can replace that error.

### Self-action

unbounded-self-action: none. There is no extra request or timer.

### Signal vs authority

No authority added (docs/signal-vs-authority.md). Displaying a request never answers it.

### Interactions

Home, Conversations and Work share the list. The same change applies wherever the list is opened before it finishes loading. The tests also cover a focused action during later refreshes and loss of access.

### External surfaces

Only the dashboard changes. The app, the daily note and the server response stay the same.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The open requests become available on the first response.
2. **Zero raw internals as primary content?** Yes.
3. **Destructive actions de-emphasized?** No new action appears.
4. **Plain language and phone width?** The list fits at 390 pixels and uses its existing words.

### 6c. Delight the user (Delight the User standard)

Chromium at 390 pixels shows the same five sample requests after opening early. The pictures use the real list component and sample data. The live failure was also reproduced separately on Studio.

- Before: upgrades/side-effects/shots/needs-first-read/before-390.png shows only “Checking what needs you…” and Hide.
- After: upgrades/side-effects/shots/needs-first-read/after-390.png shows a count of five, three requests and “2 more things need you. Show all”.

### Simplest robust route

simplestRobustRoute: this is it. The list already knows if a successful answer exists. Reusing that fact avoids another loading flag or moving the refresh timer.

### Team posture

All viewers keep their current permissions and see only the requests returned to them.

### Multi-machine posture

Each browser uses the page it loaded. The change stores nothing and needs no coordination across machines.

### Rollback cost

Revert the change and reload. Opening before the first response can leave the list stuck again.

### Seen before

- **Searched:** the history of needs-strip.js, page tests, three open pull requests and the twelve changes waiting at 07:05 Pacific.
- **Found:** #3573 introduced the compact line and #3959 covered navigation. No waiting change touched either file.
- **Differs:** this covers opening while the first answer is still on the way.

### Constitution check

One run on 25 December 2026 checked 112 standards. Rule 81 raised focus on Try again when the automatic check succeeds. The existing recovery path moves focus to the list heading when the error clears. Pressing Try again starts a newer read, so the earlier response cannot overwrite it. The change leaves both behaviors intact. The owner can still finish a focused request during ordinary polling.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code pass on 25 December 2026.

**Pictures reviewed (Ladder Operations):** before-390.png shows “Checking what needs you…” with nothing under it. after-390.png shows the count of five, three requests and a button to show the other two. Both use sample data.

## Member: A work copy inside an agent home is no longer reported as misplaced

- **Harm:** at every start the server looks for copies of the source code that lie outside every agent home. It accepted only one folder of the home. Our own build skill puts its copies into another folder of the same home. So nearly every start made a new entry in the list of open points: 117 since 20 November, 37 of them still open. Copies that really lie in a wrong place are lost among them.
- **Smallest change:** a copy that lies anywhere inside an agent home is in its place. That is one path in one function.
- **Left out on purpose:** the entries that exist already, the place where new copies are made, and the clean-up of old copies.

### Summary of the change

enumerateSafeRoots returns each agent home instead of only its .worktrees folder. Tier 1, one path in one function; the server start is unchanged.

### Decision-point inventory

None added.

### 1. Over-block

Nothing is blocked; the detector only reports.

### 2. Under-block

A copy in an unusual folder of a home is not reported. It is not in danger there.

### 3. Level-of-abstraction fit

Simplest sound route: the list of accepted folders is the only input of the rule; the rule itself is unchanged.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The detector reads folders only.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The clean-up of old copies has its own list and is not changed. Another change of the day (S857) gives the entry in the same file a steady id; the two meet in no line.

### 6. External surfaces

The entry about misplaced work copies comes only if one really lies outside every agent home, and then names only those.

### 7. Multi-machine posture

Every machine looks at its own folders only, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

What lies in the home is at home. One machine since 20 November 2026: 117 entries, 37 still open. Of 349 copies that exist there on 25 December, 294 lie inside an agent home, 47 of them in the folder of the build skill; 55 lie outside and would still be reported.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It ends a repeating entry. It adds no loop.

### Evidence pointers

tests/unit/AgentWorktreeDetector.test.ts. One machine since 20 November 2026: 117 entries, 37 still open. Of 349 copies that exist there on 25 December, 294 lie inside an agent home, 47 of them in the folder of the build skill; 55 lie outside and would still be reported.

### Seen before

- **Searched:** every place that uses the list of accepted folders, the build skill, and open changes that touch the detector.
- **Found:** only the server start uses the list. The build skill has its own folder in the agent home on purpose, and the clean-up knows both.
- **Differs:** a second folder name in the list would be missing the next one again. The rule now says what the title of the entry says.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Why is the whole home a safe place, and not only one folder of it?** The approved description of the rule gives the reason in its first section: the work folder of the agent is its home, and access can be taken away for anything outside of it. The danger ends at the edge of the home, so the rule now does too. Nothing is refused or moved by this; the detector only reports. A copy in an unusual folder of a home is not in that danger. What becomes of old copies is decided by the clean-up, which has its own list.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. It measured the harm and set the width of the repair (the whole home, not one more folder name), and sent the first version back once. A reader who did not prescribe it is still needed: Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The first version added a second function and changed the server start. Nobody else used the old function, so the old one now gives the homes and the server start is untouched.
2. The first test got its folders by hand and passed without the repair. It now takes them from the real function.
3. A folder that only begins like a home (echo and echo-old) is not taken for it: the comparison ends at a path separator. The test holds that.
4. The search for the repository has its own folders and never used this list. Its comment says so and stays true.
5. The text of the entry still recommends the usual folder for new copies. That is right.

Tier 1. Runtime file: src/core/AgentWorktreeDetector.ts and one approved description with its overview, docs/specs/AGENT-WORKTREE-CONVENTION-SPEC.md and docs/specs/AGENT-WORKTREE-CONVENTION-ELI16.md. Test file: tests/unit/AgentWorktreeDetector.test.ts.

- **Harm removed.** At every start the server looks for copies of the source code that lie outside every agent home. It accepted only one folder of the home. Our own build skill puts its copies into another folder of the same home. So nearly every start made a new entry in the list of open points: 117 since 20 November, 37 of them still open. Copies that really lie in a wrong place are lost among them.
- **Smallest change.** A copy that lies anywhere inside an agent home is in its place. That is one path in one function.
- **Left out on purpose.** The entries that exist already, the place where new copies are made, and the clean-up of old copies.
- **Over-block and under-block.** A copy in an unusual folder of an agent home is no longer reported. The danger that the entry warns of exists only outside the home.
- **Failure.** If the folder with the agent homes cannot be read, every copy is reported and the entry says that the list of homes was empty, as before.
- **Does the server wait?** No. There is one look at every start, as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine looks at its own folders only, as before.
- **External surfaces.** The entry about misplaced work copies comes only if one really lies outside every agent home, and then names only those.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that uses the list of accepted folders, the build skill, and open changes that touch the detector.
- **Found:** only the server start uses the list. The build skill has its own folder in the agent home on purpose, and the clean-up knows both.
- **Differs:** a second folder name in the list would be missing the next one again. The rule now says what the title of the entry says.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Why is the whole home a safe place, and not only one folder of it?** The approved description of the rule gives the reason in its first section: the work folder of the agent is its home, and access can be taken away for anything outside of it. The danger ends at the edge of the home, so the rule now does too. Nothing is refused or moved by this; the detector only reports. A copy in an unusual folder of a home is not in that danger. What becomes of old copies is decided by the clean-up, which has its own list.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The detector reads folders only.
