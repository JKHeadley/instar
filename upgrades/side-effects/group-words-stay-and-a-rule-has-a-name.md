# Side-Effects Review — Group: your words stay after a long conversation, and a rule may be named by its title

**Version / slug:** `group-words-stay-and-a-rule-has-a-name`

**Change class:** correction — corrects: observed: on 25 December 2026, in three long conversations, 49 of the entries listed as decisions after a compaction held no words, and 16 of 51 lasting decisions of the operator did not reach the agent; on 25 December 2026 the check before a commit refused a design paper twice because it named our own standard "Deferral = Deletion" — surface: the text an agent receives after a compaction and the check a builder meets when committing a change with a design paper

1. **Harm, one per member:** (1) After a long conversation is condensed, the agent gets a short text about it. Most entries in its list of decisions held no words, and lasting decisions of the operator were missing; in some conversations the operator's messages were still marked as somebody else's. Counted on 25 December 2026 in three long conversations. (2) Before a commit, a check looks in the design paper for work that is put off without being written down anywhere. On 25 December 2026 it refused a paper twice because the paper named our own standard "Deferral = Deletion".
2. **Smallest change:** (1) Entries without the operator's words leave that list and stand apart in the full text, with their origin; the room goes to the operator's own messages. Before the text is built, the marks that say which messages are the operator's are brought up to date. (2) The exact title of that standard is no longer a hit.
3. **Left out:** (1) The stored list of decisions and its page, a longer text, any new setting, and any shortening of live conversations. (2) Every other word the check looks for, the note that marks work as tracked, the logged exception, and what a refusal says.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Entries without the operator's words have their own section, and the marks are brought up to date first | group-words-stay-and-a-rule-has-a-name.md | upgrades/side-effects/words-stay-and-a-rule-has-a-name.eli16.md |
| The exact title of the standard is no longer a hit; a real one beside it still is | group-words-stay-and-a-rule-has-a-name.md | upgrades/side-effects/words-stay-and-a-rule-has-a-name.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An own proposal of the agent that was worth knowing is in the full text only. The title in another spelling is still refused, as before.
2. **Under-block:** The text has the same size limit: older messages of the operator can still be left out, and small ones such as "Progress?" take room too. A sentence that goes on right after the title is free as well; every other word of the paper is still looked at.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The refresh of the marks is the one that already runs when a message arrives; if it fails, the text is built from the marks as they stand, as today. A second reader of the same function follows by itself, because it reads the function from the main version.
6. **External surfaces:** The text an agent receives after a compaction; The check before a commit with a design paper.
7. **Multi-machine posture:** each machine builds the text for its own sessions from its own store, as before; the check reads the paper that is being committed.
8. **Rollback cost:** revert the commit, or one member's files. No migration. Marks brought up to date stay, and they are right.

## Framework generality

No difference: the changed lines hold no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added. The marks are brought up to date inside a build that already takes place.

## Tests

- The text after a compaction: joined with main, 392 cases of 41 files pass (286 unit, 57 integration, 49 end to end), none skipped; after a last change of wording 71 cases of five files passed again. Two new cases. Built from copies of three real conversations, the short text holds 15, 16 and 17 messages of the operator instead of 8, 5 and none.
- The name of the rule: without the repair exactly the two new cases of 33 fail; with it, joined with main, 1,460 of 1,460 cases of 21 files pass (1,417 unit, 38 integration, 5 end to end), none skipped.

## 6b. Operator-surface quality

No new button; the text for the agent has one new section in its full form.

## 6c. Delight the user

A person has to repeat less after a long conversation.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The marks are brought up to date inside a build that already takes place; a second build finds nothing new and ends there.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one run for the text after a compaction, four points, two of them taken up in the text, two runs for the name of the rule, one possible point about the check as it already was.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: After a compaction the agent gets the operator's words, not entries without them

After a compaction an agent gets a short text about its conversation, and most entries in its list of decisions held no words. Counted on 25 December 2026 in three long conversations: 49 entries without words, 13 messages of the operator; 16 of 51 lasting decisions of the operator reached the agent nowhere.
Entries without the operator's words leave that list, and the room goes to the operator's own messages. The full text lists them apart, with their origin. Before the text is built, the marks that say which messages are the operator's are brought up to date.
Left out: the stored list of decisions and its page, which still show both kinds together; a longer text; any new setting; any shortening of live conversations.

### Summary of the change

Tier 1. In standingPacket.ts a ledger entry that rests on no message of the operator goes into its own section, headed "ENTRIES WITHOUT THE OPERATOR'S WORDS", and no longer counts among the entries that are kept first. The short text only says how many there are. The full text lists each with its origin: proposed by the agent, or from a message not confirmed as the operator's. StandingPacketStager calls the existing `UserCorpus.refresh` for the conversation before it builds. foldPacket.ts maps the new section to its pointers, so that nothing is dropped silently there.

### Decision-point inventory

One existing choice: what comes first when the text has to be shortened. Entries without the operator's words come last now. No new decision point.

### 1. Over-block

Nothing is blocked. An agent proposal that was worth knowing is in the full text only.

### 1b. Simplest robust route

Only hiding the empty entries was tried first and was wrong: the text sent along before a compaction always keeps entries without a rank, so all of them would have been forced into it. A section of its own is the smallest form that holds in all three texts.

### 2. Under-block

- One-time messages of the operator ("Progress?") take room as well. The text does not judge which message is lasting.
- The text sent along before a compaction leaves entries without the operator's words out, without a count.
- The size limit is unchanged. The oldest messages are still left out in a long conversation, and counted.
- The current work line, which an agent derives, is left out more often than before. In two of the three conversations it was left out already.

### 3. Level-of-abstraction fit

The change stands where the text is put together. The stores and their writers are unchanged.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: this only orders information. An agent's proposal no longer stands under a heading that reads like the operator's decisions.

### 4b. Judgment-point check

No judgment by a model or a word list is added. An entry is the operator's when it is bound to a stored message of the operator, as before.

### 5. Interactions

- The refresh is the one that already runs when a message is captured. It does not touch the list of decisions, so it cannot put an old question to the operator again.
- One refresh covers 200 messages of the operator. The conversations with outdated marks stay under that, so one pass is enough for each.
- If the refresh fails, the text is built from the marks as they stand, as before.
- The check of every quoted message against the stored one is unchanged.

### 6. External surfaces

None. The page that shows the stored list is unchanged.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

The operator has to repeat less after a long conversation.

### 7. Multi-machine posture

Each machine builds the text for its own sessions from its own store, as before.

### 8. Rollback cost

Revert the commit. The next text is built the old way. Marks brought up to date stay, and they are right.

### Self-action

None is added. The refresh runs inside a build that already takes place.

### Seen before

- **Searched:** the history of standingPacket.ts, userCorpus.ts and anchorLedger.ts, and the open pull requests, on 2026-12-25
- **Found:** #5094 (2026-12-24), which repaired how the operator's messages are recognised
- **Differs:** #5094 corrects a conversation at the operator's next message only. One conversation was compacted twice on 2026-12-25 and still had none of the operator's messages in its text. The entries without words were not part of it

### Evidence pointers

- Built from copies of the real stores of three conversations on 2026-12-25, old code against new. Messages of the operator in the short text: 8 to 15, 5 to 16, 0 to 17. Entries without words: 12, 17 and 20 to none. Of the 16 lasting decisions that had reached the agent nowhere, 7 now stand in the short text word for word (1, 2 and 4); none did before. All texts passed the existing verification and stayed within 6,000 characters.
- In four conversations 155 of 163 entries without words rest on a message the agent wrote. The other 8 rest on messages of the operator that were stored as somebody else's.
- The other 9 are not solved by this change. They are older messages for which the short text has no room.
- The type-check passed. 41 test files that name the changed modules passed on a second machine, joined with main: 286 unit, 57 integration and 49 end-to-end cases, none skipped. After that only the wording of the heading and its count changed; five test files passed again on that version (71 cases, none skipped).
- Not proven yet: a real compaction after the install. The same three conversations are measured again then.

### Constitutional review

Checked on the final draft; four points. The first two were taken up after the check: the wording of the heading and the evidence changed, nothing else.

- "Attributed Statements Trace to Their Source: the heading declares unbound entries are not the operator's decisions." Right. The heading now says what is known: the entries stand without the operator's words, and their message is not confirmed as the operator's.
- "Bug-Fix Evidence Bar: more messages do not prove that the 16 missing decisions came back." Right. It was counted: 7 of the 16 now stand in the short text word for word, none of them before. The other 9 are not solved by this change.
- "Verify the State, Not Its Symbol: a failed refresh is accepted silently." The text is then built from the marks as they stand, which is what happens every time today. Delivering no text would lose more. The sentence in the text says that no message "has been listed", not that the operator wrote none.
- "Judgment Within Floors: a limit of five message numbers for each entry." An existing line that this change only moves. It limits the numbers printed beside an entry, not the operator's messages.

### Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added.

### Second-pass review

**Reviewer:** Ladder Operations

**Verdict:** PASS on the code at head 2e4c2601, by reading, 2026-12-25; the reviewer had no hand in the change and ran no test.

- A section that shows nothing gives no heading, but its entries are counted in the closing section and named in the omitted list. The verification does not require the new heading, so a conversation without such entries passes as before. No line of it can pass for a quote or a ledger label.
- No entry can vanish from every text: the full text always takes every part, the short one counts it, the fold text takes it with the pointers. The text sent along before a compaction leaves it out without a count; that is intended.
- The refresh inside the build can ask for one more build of the same conversation. The second one finds nothing new and it ends there. With more than 200 rows it goes on in steps until the list is complete. It asks no model and does not touch the ledger. A fault is caught.
- Note, holds nothing: the line "no live entry rests on the operator's own words" also appears when the only bound message is missing; that text is refused anyway.

## Member: Naming a rule is not taken for work put off

- **Harm:** before a commit, a check looks in the design paper for work that is put off without being written down anywhere. On 25 December 2026 it refused a paper twice, at 17:33 and 17:39, because the paper named our own standard "Deferral = Deletion". The builder had to reword the name of the rule to get on.
- **Smallest change:** the exact title of that standard is no longer a hit.
- **Left out on purpose:** every other word the check looks for, the note that marks work as tracked, the logged exception, and what a refusal says.

### Summary of the change

findOrphanDeferrals skips a hit that starts the exact text "Deferral = Deletion". Tier 1, the lightest of the review levels: one line in a script for builders, undone by a revert.

### Decision-point inventory

None is added. An existing refusal no longer fires on one exact title.

### 1. Over-block

The title in another spelling, for example in small letters, is still refused, as before.

### 2. Under-block

A sentence that goes on right after the title, such as "Deferral = Deletion of the wiring", is free as well; it says nothing of work put off. Only the word "Deferral" at the start of the exact title is skipped; every other word of the paper is still looked at, also in the same line.

### 3. Level-of-abstraction fit

Simplest sound route: inside the one function that looks for these words; its only caller stays as it is.

### Framework generality

No difference: the check runs when a change to Instar is committed, the same for claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The logged exception for a paper that must pass is not touched, and it is no longer needed for the title. A second reader of the same function follows by itself, because it reads the function from the main version. That same reader refuses the title until this change is on main, so the design paper of the work cards (docs/specs/agent-work-cards-default.md), which had to reword it, can carry the title again with its next change.

### 6. External surfaces

The check before a commit with a design paper. No route, page or stored data changes.

### 7. Multi-machine posture

No state. The check reads the paper that is being committed.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A paper can name the rule it follows, and work that is really put off is still found. The real check in a made-up repository on 25 December 2026. Before: a paper that only names the standard is refused. After: it passes. With "Runtime wiring is deferred for v2." beside the title both versions refuse, and the new one names only that word. Over the design papers of the project the change adds no hit anywhere and removes hits in five papers.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/instar-dev-precommit-deferrals.test.ts. The real check in a made-up repository on 25 December 2026. Before: a paper that only names the standard is refused. After: it passes. With "Runtime wiring is deferred for v2." beside the title both versions refuse, and the new one names only that word. Over the design papers of the project the change adds no hit anywhere and removes hits in five papers.

### Seen before

- **Searched:** the check, its helper for code words, the sixteen tests that name the file, open pull requests and waiting changes.
- **Found:** the check already lets known code words in a list pass, for the same reason: they name something and put nothing off.
- **Differs:** that helper only knows words in code marks. The title of the standard stands in ordinary text.

### Constitution check

Two completed runs on 25 December 2026, 112 standards each, the second on the final text; both name the same one possible point, answered here. The code stays.

- **The check refuses on words alone and cannot tell by the spelling whether work was put off (Signal vs. Authority)?** That is true of the check as it was before, and this change does not claim to repair it. It adds no refusal and takes one wrong refusal away: the one that was seen on 25 December 2026. The other ways past a wrong hit stay as they are, the note that marks work as tracked and the logged exception. Whether a reader that understands the text should decide instead is a question about the whole check, and it is not answered by this change.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of b7c36f42 on 25 December 2026. Increasing Throughput read the code as well. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Only the exact title is free: capital letters count, the comparison starts at the hit, and the letter after "Deletion" is looked at, so "Deletions" stays a hit. A sentence that goes on after the title is free as well. The reader calls that harmless: it says nothing of work put off, and a real word beside it is judged on its own.
2. A real one beside the title is still refused. The second case proves it, and also that the title is not named.
3. The line stands inside the function, so the places that cut this block out of the file get it too.

No pictures: nothing on a page changes.

Tier 1. Runtime file: scripts/instar-dev-precommit.js. Test file: tests/unit/instar-dev-precommit-deferrals.test.ts.

- **Harm removed.** Before a commit, a check looks in the design paper for work that is put off without being written down anywhere. On 25 December 2026 it refused a paper twice, at 17:33 and 17:39, because the paper named our own standard "Deferral = Deletion". The builder had to reword the name of the rule to get on.
- **Smallest change.** The exact title of that standard is no longer a hit.
- **Left out on purpose.** Every other word the check looks for, the note that marks work as tracked, the logged exception, and what a refusal says.
- **Over-block and under-block.** Over-block: a title in another spelling is still refused. Under-block: text right after the title is read as before, so work put off there is still found by its own words.
- **Failure.** If the text differs from the title by one letter, the check does what it did before.
- **Does the server wait?** No. It is one comparison of text while the check runs.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The check reads the paper that is being committed.
- **External surfaces.** The check before a commit with a design paper. No route, page or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the check, its helper for code words, the sixteen tests that name the file, open pull requests and waiting changes.
- **Found:** the check already lets known code words in a list pass, for the same reason: they name something and put nothing off.
- **Differs:** that helper only knows words in code marks. The title of the standard stands in ordinary text.

### Constitution check

Two completed runs on 25 December 2026, 112 standards each, the second on the final text; both name the same one possible point, answered here. The code stays.

- **The check refuses on words alone and cannot tell by the spelling whether work was put off (Signal vs. Authority)?** That is true of the check as it was before, and this change does not claim to repair it. It adds no refusal and takes one wrong refusal away: the one that was seen on 25 December 2026. The other ways past a wrong hit stay as they are, the note that marks work as tracked and the logged exception. Whether a reader that understands the text should decide instead is a question about the whole check, and it is not answered by this change.

### Framework generality

No difference: the check runs when a change to Instar is committed, the same for claude-code, codex-cli and gemini-cli.
