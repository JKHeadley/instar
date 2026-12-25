# Side-Effects Review — Group: replaced facts leave the memory file, two reports count correctly, and six unused scripts go

**Version / slug:** `group-four-small-corrections`

**Change class:** correction — corrects: observed: between 18 and 24 December 2026 three agents reported that facts already replaced still stood in the memory file, at one agent 45 of 101 entries; on 23 December one duplicate and two late confirmations raised a notice of three duplicates, and on 24 December a recovery report showed 28 shortened conversations and explained only five — surface: the generated part of MEMORY.md, the notice about paused automatic repairs, and the recovery report for Codex conversations

1. **Harm, one per member:** (1) A fact that was replaced still stood beside the new one in the memory file that every session reads: six reports of three agents since 18 December 2026, at one agent 45 of 101 entries. (2) On 23 December (UTC) one duplicate and two late confirmations raised a notice that spoke of three duplicates. (3) On 24 December the recovery report of one machine showed 28 shortened Codex conversations, none confirmed and five waiting, and did not say what became of the other 23. (4) Six trial scripts of March 2026 are named by nothing, but their 1,870 lines travel to every agent with each update; no failure is claimed for them.
2. **Smallest change:** the export of the memory file leaves out a fact when the one that replaced it is itself still valid; the notice says that repairs were paused and what was counted; the report also gives the number of shortenings that a later one replaced; and the six scripts are deleted.
3. **Left out:** search, the confidence value and the stored memories; another limit or counting window for the repairs, any judgment whether a recovery worked, and about thirty other scripts started by hand, which each need their own look. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only the written file changes; the stored facts stay | group-four-small-corrections.md | upgrades/side-effects/four-small-corrections.eli16.md |
| Two sentences of one notice; the limit does not change | group-four-small-corrections.md | upgrades/side-effects/four-small-corrections.eli16.md |
| One more number in an existing report | group-four-small-corrections.md | upgrades/side-effects/four-small-corrections.eli16.md |
| Only a removal | group-four-small-corrections.md | upgrades/side-effects/four-small-corrections.eli16.md |

The four members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all four are small and independent. One test run serves them, and each can be undone alone.
- **What is run:** the own tests of the members, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none. The memory file, the notice, the report and the scripts do not call each other.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing is blocked. A fact is left out of the file only while the one that replaced it is valid; two facts that replace each other both stay.
2. **Under-block:** nothing passes that was stopped before. The pause of the repairs comes at the same count as before.
3. **Level of abstraction:** the words and the number stand where the notice and the report are already made.
4. **Signal vs authority:** both are reports and decide nothing. See docs/signal-vs-authority.md.
5. **Interactions:** who repairs what, the waiting times and the delivery of the notice stay as they are.
6. **External surfaces:** the notice keeps its place and its priority. The report has one more optional number, `superseded`; a reader who does not know it can leave it out.
7. **Multi-machine posture:** machine-local by design: each machine reports what it saw. An older machine leaves the number out, which means unknown, not zero.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

The new number appears for engines that carry the recovery information on the next message, which is Codex (codex-cli) today; for claude-code and gemini-cli the report is the same as before. The notice and the removed scripts do not depend on an engine.

## Self-action

unbounded-self-action: no controller, timer, retry or message is added. The notice comes at the same moment and as often as before.

## Tests

- Memory file: without the repair 1 of the 22 cases of the export file fails, as planned. Joined with main of 24 December, 53 unit, 23 integration and 55 end-to-end cases in 10 files pass, none skipped.
- Notice: without the change the 1 new case of 65 unit cases fails, as planned. Joined with main of 24 December, 65 unit, 11 integration and 3 end-to-end cases pass; three further end-to-end entries of that file are only planned, as before.
- Report: without the change the 1 new case of 72 unit cases fails, as planned. Joined with main of 24 December, 98 unit, 5 integration and 3 end-to-end cases pass, none skipped.
- Scripts: nothing fails without the change, because it repairs nothing. Joined with main, 806 unit cases in 22 files and 31 integration cases in 2 files that read the scripts folder pass, none skipped.

## 6b. Operator-surface quality

The notice names the action first ("I paused automatic repairs"), then the conversation, then in words what was counted. It has no new button and asks for nothing.

## 6c. Delight the user

Sessions no longer read an old fact beside the new one, and the owner no longer reads of three duplicates when there was one. The text of the notice before and after stands in the member's record.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new starts or repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the notice and the report exist, and the monitor already keeps the replaced shortenings apart.
- **Differs:** the words called every count a duplicate, and the totals did not name what was set aside.

## Constitution check

Checked once for each change on 24 December 2026, every run completed. Memory file: two possible points, the limit of 200 facts and that each machine writes its own file; both existed before and are not changed. Notice: one possible point, the limit of three events was not derived; this change only describes it. Report: no finding. Scripts: one point, existing installations might keep the files; answered, they lie only inside the installed package, whose folder an update replaces as a whole.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A replaced fact stays out of the memory file

### Summary of the change

Harm. A fact that was replaced still stands beside the new one in the memory file that every session reads. Three agents reported this since December 18, six reports in all; at one agent 45 of 101 entries were replaced ones. Replacing only halves a fact's confidence, and half is often still enough to be shown.
Smallest change. The export leaves out a fact when the fact that replaced it is itself still valid. If the replacement has expired, the old fact is shown. Two facts that replace each other both stay.
Left out. No change to search, to the confidence value or to stored memories, and nothing against new duplicates being learned.

### Decision-point inventory

One existing decision changes: which facts the export shows. It stays a fixed rule, without a model call.

### 1. Over-block

A fact replaced by mistake disappears from the memory file while its replacement is valid. It stays stored, and search still finds it.

### 1b. Simplest robust route

Leave replaced facts out when the file is written. Keep.
Lower the confidence of a replaced fact further. Cut: it changes stored memories and also affects search.
Delete replaced facts. Cut: it cannot be undone.

### 2. Under-block

A duplicate that nobody marked as replaced still shows. Circles of three or more facts would all be left out; in the 752 replacements stored at one agent there is no circle at all, so no code was added for it.

### 3. Level-of-abstraction fit

The export already decides by confidence, age and source what is shown. This is one more rule at the same place.

### Framework generality

The change is framework-agnostic. The memory file is the same for every framework.

### 4. Signal and authority

The rule only reads the existing record of a replacement. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment by a model.

### 5. Interactions

The limit of 200 facts is applied after this rule, so places held by replaced facts go to valid ones. Notes that other jobs add below the generated part are not touched.

### 6. External surfaces

MEMORY.md becomes shorter where replaced facts stood in it. The count of facts left out, which the export already reports, includes them. No route changes.

### 7. Multi-machine posture

Unchanged. Each machine writes the file from its own stored memories, as before.

### 8. Rollback cost

Revert the commit. The next export shows the old facts again.

### Installed agents

The change is in the server program. No hook, setting, skill or briefing changes, so no migration is needed. The file changes at its next export.

### Conclusion

Tier 1. About eight lines, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/memory-exporter.test.ts holds two new cases with a real database: a replaced fact is left out and comes back when its replacement has expired, and two facts that replace each other both stay. Without the repair the first case fails and the second passes; the second only guards against leaving out too much.

### Seen before

- **Searched:** the export, the memory store, their tests, the landing list and the open pull requests. The Disk Steward session had this point in reserve and had not started.
- **Found:** #5095 changed the same file on December 24. It keeps notes below the generated part and does not look at replacements.
- **Differs:** no earlier change reads the record of a replacement in the export.

### Constitution check

One run on this record on December 24, completed, 112 rules, two possible violations. No code was changed.

- **Judgment within floors.** Named because the export shows at most 200 facts. The limit existed before and is not changed. This change frees places in it, because replaced facts no longer take them.
- **An Instar agent is always a multi-machine entity.** Named because each machine writes the file from its own stored memories. That was so before and is not changed. The rule is the same on every machine.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (c0461937). The reviewer confirmed that the record points from the new fact to the old one. The reviewer asked for one comment to promise less, because in a ring of three facts all three would be left out; section 2 says so. After the reading only that comment changed. No type check or test by the reviewer.

## Member: The notice about paused repairs says what it counted

On December 23 UTC one duplicate and two late confirmations triggered a notice claiming three duplicates.
Change the title and body of the existing notice to explain what counts toward the limit.
Keep the threshold, retries, routing, priority and ownership rules unchanged.

### Review

- Evidence. The regression drives one duplicate through two confirmation timeouts and checks the single incident, pause and notice. The existing repeated detection case checks the same threshold.
- Over-blocking. This report adds no condition that could block work.
- Limits. The revised notice says that automatic repairs paused and explains why one incident can count several times. It keeps the conversation reference and tells the reader where to find the detailed log. The same system still decides when to pause. The wording cannot tell us why the second machine missed the deadline or whether a second copy is still running. The agent can check its own log to distinguish missed confirmations from separate incidents. Automatic repair resumes when enough events age out of the counting window.
- Layer. The existing monitor already has the inputs at the point where it reports the result.
- Authority. Only the description changes. No new decision or judgment is made. See docs/signal-vs-authority.md.
- Interactions. Keep the threshold, retries, routing, priority and ownership rules unchanged.
- External effects. Readers receive the revised report through the current delivery path. No additional message, identifier or network request is needed.
- Multiple machines. Each machine reports its own observations. No stored state changes format.
- Rollback. Revert the reporting change and restart the updated process. No migration is needed.

### 6c. Notice on a narrow screen

The first line names the action and the conversation. The next lines explain the count in words. No new controls, icons or layout are introduced. These are text previews of the same example.

Before
> Conversation telegram:12345 keeps re-duplicating — auto-reconcile stopped
>
> This conversation duplicated 3 times inside the window.

After
> I paused automatic repairs for conversation telegram:12345
>
> I reached the limit of 3 events. I count each duplicate I detect and each time another machine misses the deadline to confirm a repair. One duplicate can count more than once. Details are in logs/duplicate-reconciler.jsonl.

### Constitution check

One completed run on 24 December 2026, 112 standards, one possible finding: the limit of three events was not derived. This change does not touch the limit; it only describes it, and the limit is named under what was left out.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The recovery totals for Codex count the replaced shortenings

On December 24 the Studio reported 28 Codex compactions, zero confirmed and five pending. The summary omitted the reason for the other 23.
Expose the difference between detected and judged totals as superseded for engines that carry recovery data on the next prompt.
Keep the detection, recovery, timing and health decisions unchanged.

### Review

- Evidence. The regression reads one pending compaction and then two replacements before any prompt. It checks zero and two replacements while the pending count stays at one.
- Over-blocking. This report adds no condition that could block work.
- Limits. The new count explains that gap. A reader can now see how many earlier checks were replaced without reading individual conversation records. The count cannot prove that recovery succeeded or failed. The monitor still waits for the same evidence and takes exactly the same actions. Older servers may omit this field. Readers should treat a missing count as unknown until those servers update.
- Layer. The existing monitor already has the inputs at the point where it reports the result.
- Authority. Only the description changes. No new decision or judgment is made. See docs/signal-vs-authority.md.
- Interactions. Keep the detection, recovery, timing and health decisions unchanged.
- External effects. Readers receive the revised report through the current delivery path. No additional message, identifier or network request is needed.
- Multiple machines. Each machine reports its own observations. No stored state changes format.
- Rollback. Revert the reporting change and restart the updated process. No migration is needed.

The optional superseded field belongs to the existing engine summary. No new screen or route is involved. Counting the records the monitor already excludes avoids a second classification rule.

### Constitution check

One completed run on 24 December 2026, 112 standards, no finding.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: Six trial scripts that nothing names are removed

### Three questions

1. **Harm removed, and how often:** no failure is claimed. Six scripts were written in March 2026 to try out the message relay by hand. Nothing names them any more, but all 1,870 lines still travel to every agent with each update.
2. **Smallest change:** delete the six files. Nothing else has to change, because nothing refers to them.
3. **Left out on purpose:** about thirty other hand-run scripts that no code names. A document still points to most of them, or they are younger, so each would need its own look.

### What is known and what is inferred

- Known: the owner of agent identity and pairing said on 24 December 2026 that the six files may go.
- Known: `seed-registry.mjs` registers made-up agents at a relay, and three others connect to the public relay when somebody starts them. Nothing in the project starts them; whether a person did so by hand is not recorded.
- Known: `scripts/pre-push-e2e-scope.mjs` looked unused in the same search and is used by the push hook; it stays.

### What changes

- `scripts/demo-two-agents.mjs`, `scripts/seed-registry.mjs`, `scripts/test-bootstrap-relay.mjs`, `scripts/test-multi-agent-relay.mjs`, `scripts/test-relay-cloud.mjs`, `scripts/test-relay-live.mjs` are removed (1,870 lines).

### 1. Over-block

None.

### 2. Under-block

None.

### 3. Level-of-abstraction fit

The files themselves.

### 4. Signal vs authority compliance

None. No check or permission goes away.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The relay, its program and its tests under `tests/` are not touched.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person can see changes.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: unused files are removed. Keeping them outside the package instead would need a new rule for what travels, for files nobody runs.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing runs on any machine that did not run before.

### Team posture
Who may see or act stays as it is. The removed files never ran inside the program and offered no list, page, address or right; so nothing becomes visible to anyone, nothing that was private is shared, and a person without access is refused in the same places as before.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** each file name in the whole repository, including workflows, hooks and package file; the history of the files; the owner
- **Found:** no mention outside the six files; unchanged since March apart from one line in April
- **Differs:** nothing is rebuilt.

### Constitution check

24 December 2026, 19:26 PT, on the final text: one run, completed, 112 standards, one point: existing installations might keep the six files. Answer: they lie only inside the installed package, whose folder an update replaces as a whole; nothing copies them into an agent's own folder, so there is nothing to clean up.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: asked for; the answer is recorded in the pull request.
