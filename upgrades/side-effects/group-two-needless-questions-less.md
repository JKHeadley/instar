# Side-Effects Review — Group: one notice about work copies, and own pages are known

**Version / slug:** `group-two-needless-questions-less`

**Change class:** correction — corrects: observed: from 2026-12-18 to 2026-12-25 one agent opened 23 separate notices about the same misplaced work copies, and a report of 2026-07-21 (fb-5fdb13ae), still so on 2026-12-25, says that the message check does not know the address of our own published pages — surface: the notice about work copies and the check before a message is sent

1. **Harm, one per member:** (1) The notice that work copies stand outside the agent homes opened again as a new one whenever the list had changed by one entry: 23 open notices in seven days on one agent, and the older ones showed numbers that were no longer true. (2) Before a message is sent, a check questions links it does not know. Its list had a misspelt name for the service that carries the pages an agent publishes, so a true link to an own page could be held up: one report of 21 July 2026, still so on 25 December.
2. **Smallest change:** (1) The notice has one fixed name, and a changed list refreshes it. (2) The right address is accepted as an exact host, and the wrong name leaves the list.
3. **Left out:** (1) notices that are already open, the search for such work copies and the file that is written when no messenger is set up; (2) the other names in the list of the check.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One fixed name; a changed list refreshes the open notice | group-two-needless-questions-less.md | upgrades/side-effects/two-needless-questions-less.eli16.md |
| Exact host only; a name that merely contains it is still questioned | group-two-needless-questions-less.md | upgrades/side-effects/two-needless-questions-less.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both end a needless question to somebody who has done nothing wrong, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused, except that links to the misspelt address, which nobody here uses, are questioned like any unknown link.
2. **Under-block:** none found. A host that merely contains the right name is still questioned.
3. **Level of abstraction:** each correction stands where the wrong name was given.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none.
6. **External surfaces:** the list of open notices shows one entry instead of many.
7. **Multi-machine posture:** machine-local by design, as in the members' records: each machine looks at its own work copies and checks its own messages.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

No member branches on the program that runs a session (claude-code, codex-cli or gemini-cli).

## Self-action

unbounded-self-action: no timer, retry or job is added. Repeated notices stop.

## Tests

- Notice about work copies: without the repair 16 of 19 cases of the two test files pass and exactly the three planned fail; with it all 383 cases of the 7 named files pass, none skipped.
- Address of own pages: without the repair 10 of 11 cases of the test file pass and exactly the planned one fails; with it all 351 cases of the 14 named files pass, none skipped.

## 6b. Operator-surface quality

One notice instead of many. No new text or button.

## 6c. Delight the user

The owner sees one notice that stays true instead of a growing row of old ones.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; repeated notices fall away.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** both corrections stand in checks that were there before.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, both runs completed; every point is answered in the member's record: two for the notice and one for the check.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: One notice about misplaced work copies

- **Harm:** the notice that work copies stand outside the agent homes opened again as a NEW one whenever the list had changed by a single entry. On one agent that made 23 open notices in seven days, all about the same thing, and the older ones showed numbers that were no longer true.
- **Smallest change:** the notice has one fixed name. A changed list refreshes the open notice instead of opening another.
- **Left out on purpose:** the notices that are already open, the search for such work copies itself, and the file that is written when no messenger is set up. That file still records each changed list once, as before.

### Summary of the change

The notice about misplaced work copies has one fixed name, so a changed list refreshes it. Tier 1, one runtime file.

### Decision-point inventory

None added.

### 1. Over-block

None in the search. The answer "will not be done" now also holds for a changed list, for the usual time.

### 2. Under-block

An agent whose list of notices runs without the newer rules keeps the first list in the notice until it is closed; before, it got a new one each time.

### 3. Level-of-abstraction fit

Simplest sound route: the one who raises a notice knows what the condition is. The list only sees names.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the server looks for work copies, whichever program uses them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list refreshes an open notice under the same name and tells the hub about the change, as it does for every other notice. The check that a notice may reopen after it was closed is the one that existed.

### 6. External surfaces

One notice instead of several. Its text is unchanged. Notices that were open before the update stay until somebody closes them or they expire.

### 7. Multi-machine posture

Each machine looks at its own disk and keeps its own notice, because work copies belong to one disk. The joined list shows one row for each machine that has the condition.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One condition, one notice. That no second one opens is checked after the release. Twenty-three new notices between 18 and 25 December 2026 on one agent, counted in its saved list.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; repeated notices fall away.

### Evidence pointers

tests/unit/AgentWorktreeDetector.test.ts and tests/unit/AgentWorktreeDetector-attention-wireup.test.ts. Twenty-three new notices between 18 and 25 December 2026 on one agent, counted in its saved list.

### Seen before

- **Searched:** the history of the detector, everything that names the notice, the update steps, and open changes that touch the file.
- **Found:** on 5 June 2026 one notice for each work copy became one notice for each list, because 110 had come at once. The part that keeps notices has since learned to refresh an open one.
- **Differs:** this is the last step of the same path: one notice for the condition. The update step of June clears only the names used before it and does not touch this one.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Why does each machine keep its own notice?** A misplaced work copy lies on the disk of one machine and can only be moved there. One joined notice would have to say whose copies it means. The joined list already shows a row for each machine.
- **Was it proven on the user's own channel?** Not before the release, and the conclusion says so. The text and the way to the user are unchanged; only the name of the notice is fixed. The verification lines name the runs; the reader reads the code and runs no tests.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The list refreshes an open notice of the same name, reopens a closed one, and keeps a declined one quiet for its usual time. That was read in the part that keeps notices.
2. The hash of the list stays only as the key of the fallback file, so a changed list is still written there.
3. Nothing else in the source reads the old name with the hash. The update step of June clears only the older form.

The first run showed one old case that demanded a new number for a changed list. Builder and reader had both overlooked it. It now demands the same number with the new text; the product code was not touched.

Tier 1. Runtime file: src/core/AgentWorktreeDetector.ts. Test file: tests/unit/AgentWorktreeDetector.test.ts and tests/unit/AgentWorktreeDetector-attention-wireup.test.ts.

- **Harm removed.** The notice that work copies stand outside the agent homes opened again as a NEW one whenever the list had changed by a single entry. On one agent that made 23 open notices in seven days, all about the same thing, and the older ones showed numbers that were no longer true.
- **Smallest change.** The notice has one fixed name. A changed list refreshes the open notice instead of opening another.
- **Left out on purpose.** The notices that are already open, the search for such work copies itself, and the file that is written when no messenger is set up. That file still records each changed list once, as before.
- **Over-block and under-block.** No condition is hidden. The one notice shows the newest list. If the owner has said that it will not be done, a changed list stays quiet for the usual 30 days; before, it came back as a new notice.
- **Failure.** If the notice cannot be delivered, the same path as before decides. The file for agents without a messenger works as before.
- **Does the server wait?** No. One name is a fixed word instead of a computed one.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at its own disk and keeps its own notice, because work copies belong to one disk. The joined list shows one row for each machine that has the condition.
- **External surfaces.** One notice instead of several. Its text is unchanged. Notices that were open before the update stay until somebody closes them or they expire.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the detector, everything that names the notice, the update steps, and open changes that touch the file.
- **Found:** on 5 June 2026 one notice for each work copy became one notice for each list, because 110 had come at once. The part that keeps notices has since learned to refresh an open one.
- **Differs:** this is the last step of the same path: one notice for the condition. The update step of June clears only the names used before it and does not touch this one.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Why does each machine keep its own notice?** A misplaced work copy lies on the disk of one machine and can only be moved there. One joined notice would have to say whose copies it means. The joined list already shows a row for each machine.
- **Was it proven on the user's own channel?** Not before the release, and the conclusion says so. The text and the way to the user are unchanged; only the name of the notice is fixed. The verification lines name the runs; the reader reads the code and runs no tests.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the server looks for work copies, whichever program uses them.

## Member: The message check knows the address of own pages

- **Harm:** before an agent sends a message, a check looks for links it does not know and questions them, because an invented link is a known fault. The public pages an agent publishes itself stand on telegra.ph. The check had telegraph.ph in its list, a different address that nobody here uses. So a true link to an own page could be held up as unfamiliar, and a wrong one was let through.
- **Smallest change:** telegra.ph is accepted as an exact host, and the wrong name leaves the list.
- **Left out on purpose:** the other names in the list. Several of them are searched anywhere in the link, so a link that only contains such a name passes too. That was so before and no harm of it was reported.

### Summary of the change

The list of known addresses in the message check gets the right name of our page service and loses the wrong one. Tier 1, one script.

### Decision-point inventory

None added; one entry of an existing list is corrected.

### 1. Over-block

A link to telegraph.ph is questioned from now on. Nothing in the source uses it.

### 2. Under-block

Other names of the list are still searched anywhere in the link, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the list of known addresses is the place that had the wrong name. The exact comparison stood a few lines above and is used again.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the script checks a text and does not ask who wrote it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The update writes the script freshly each time, so agents that exist get it without a step of their own. The agent's own tunnel address and links shown by a tool are handled before and after this place as before.

### 6. External surfaces

One question less before a message with a link to an own page. No text changes.

### 7. Multi-machine posture

Each machine gets the script with its next update. Nothing is kept or sent.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Links to our own public pages pass. The wrong name no longer does. One report of 21 July 2026, checked again in the main line on 25 December 2026.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/unit/convergence-check-url-resolves.test.ts. One report of 21 July 2026, checked again in the main line on 25 December 2026.

### Seen before

- **Searched:** the history of the check, the part that publishes pages, all tests of the check, and open changes that touch the script.
- **Found:** Tailscale's sign-in address was added on 6 November 2026 as an exact host after the same kind of refusal. Links that stood in the output of a tool are accepted since then as well, which made this fault rarer.
- **Differs:** the exact comparison is used again, and a wrong entry is taken out.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **May a list of names hold up a message?** That is how the check has worked since it was written, and this change gives it no new power. It asks the agent to look at the link again; the agent can show where the link comes from. The change makes one wrong question less.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The reader asked for the exact comparison after the first version. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading, after one repair. It ran no tests.

1. The first version searched the name anywhere in the link. A foreign host with the name in its path would have passed. Now the whole host is compared, and the test covers it.
2. The wrong name telegraph.ph is used nowhere in the source or the tests.
3. The update writes the script freshly every time, so agents that exist get it.

Tier 1. Runtime file: src/templates/scripts/convergence-check.sh. Test file: tests/unit/convergence-check-url-resolves.test.ts.

- **Harm removed.** Before an agent sends a message, a check looks for links it does not know and questions them, because an invented link is a known fault. The public pages an agent publishes itself stand on telegra.ph. The check had telegraph.ph in its list, a different address that nobody here uses. So a true link to an own page could be held up as unfamiliar, and a wrong one was let through.
- **Smallest change.** Telegra.ph is accepted as an exact host, and the wrong name leaves the list.
- **Left out on purpose.** The other names in the list. Several of them are searched anywhere in the link, so a link that only contains such a name passes too. That was so before and no harm of it was reported.
- **Over-block and under-block.** The wrong name telegraph.ph is now questioned like any other unknown address. No page of ours stands there.
- **Failure.** If the host cannot be read from a link, the link is treated as before.
- **Does the server wait?** No. One comparison of two short texts in a script.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine gets the script with its next update. Nothing is kept or sent.
- **External surfaces.** One question less before a message with a link to an own page. No text changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the check, the part that publishes pages, all tests of the check, and open changes that touch the script.
- **Found:** Tailscale's sign-in address was added on 6 November 2026 as an exact host after the same kind of refusal. Links that stood in the output of a tool are accepted since then as well, which made this fault rarer.
- **Differs:** the exact comparison is used again, and a wrong entry is taken out.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **May a list of names hold up a message?** That is how the check has worked since it was written, and this change gives it no new power. It asks the agent to look at the link again; the agent can show where the link comes from. The change makes one wrong question less.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the script checks a text and does not ask who wrote it.
