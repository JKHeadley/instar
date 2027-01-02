# Side-Effects Review — Group: The source search hides less, and an unused folder reminder is retired

**Version / slug:** `group-less-hidden-and-less-collected`

**Change class:** correction — corrects: observed: The session monitor checked working folders repeatedly, but the December review found no restored folder.; A question about who set something up did not show the message it was about, because a model picked other messages and the search then hid everything else that shared words with the question. — surface: the session monitor and the resume of a conversation and the search for who said something, which a person or an agent starts

1. **Harm, one per member:** (1) The monitor repeatedly checked project folders and saved branch details. In the resumes reviewed, none of those records produced a reminder. (2) The search had found the right message, but only the picks of the model were shown. So the right message could be missing from the answer, and nothing said that more had been found.
2. **Smallest change:** (1) The folder lookup, the saved reminder and its setting leave the session monitor and the resume path. `src/core/SessionBuildContextStore.ts` is deleted because the reminder was its only consumer, and `tests/unit/session-build-context-store.test.ts` because it tested only that store. (2) The word matches stay behind the picks, each marked as no proof, and ten are shown instead of six.
3. **Left out:** (1) The ordinary resume instructions, the recovery when a conversation cannot reopen and the protection of unfinished work remain in place. (2) No prompt, no rule about who counts as sender, no setting and no further model call. Messages that never get among the forty the model chooses from stay out of reach.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Instar stops collecting folder details for an optional resume note | group-less-hidden-and-less-collected.md | upgrades/side-effects/less-hidden-and-less-collected.eli16.md |
| The search for who said something keeps the word matches behind the messages a model picked | group-less-hidden-and-less-collected.md | upgrades/side-effects/less-hidden-and-less-collected.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both clear away something that stood in the way: a pick that hid the other matches, and a background check that produced no reminder in the resumes reviewed, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** The setting `sessions.respawnBuildContext` is removed. An old value is ignored. For the source search no setting is added.

## Side-effects questions

1. **Over-block:** A conversation with a recent matching folder record no longer receives that extra hint. Nothing is held. The search stops nothing.
2. **Under-block:** The separate checks that protect a folder with unfinished changes still apply. A shown message can still be the wrong one, and a longer list holds more such messages. Each word match carries the line that it is no proof.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No right changes. The rules for reopening sessions and for protecting folders stay in force. Who may see a message is decided before, by the same check as today. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The shared reading of a session still returns the process number and the recent text. An old setting is ignored, and existing records stay on disk. The automatic check of quotes and the daily audit use another function and are not changed.
6. **External surfaces:** One optional sentence leaves the text that the agent gets when it resumes work; The answer of the search holds up to thirteen suggestions: up to three picks, then up to ten word matches.
7. **Multi-machine posture:** An updated computer ignores its saved reminder. An older one can use its own records until it is updated. The computer that is asked puts the list together. Another computer only sends its candidates, in the same form as before.
8. **Rollback cost:** revert the commit, or one member's files. For the retired reminder: revert. That restores the reader and the writer. Existing records stay on disk. For the source search: revert. Nothing is stored.

## Framework generality

The session monitor is shared. Each engine still uses its normal resume command. The picks come from the model of whichever engine the agent has. Without a model the word matches are shown, as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly two of the 175 cases in its six test files fail. With it all 81020 cases of the 4196 named files pass.
- Without the repair exactly five of the 55 cases in its two test files fail. With it all 19387 cases of the 114 named files pass, none skipped.

## 6b. Operator-surface quality

No screen changes. No screen changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. Recurring work is taken away. No timer or retry is added. No timer, start or repeat is added. The same two model questions run within the same limit.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Instar stops collecting folder details for an optional resume note: Earlier landed changes: none near. Words searched: collecting, details, reminder, resume, reopen, monitor, folder, unfinished.
  - The search for who said something keeps the word matches behind the messages a model picked: 2026-12-31 #5768 "The search for who said something shows word matches instead of nothing"; 2027-01-01 #5831 "The search for who said something finds messages that use a short form such as VM"; 2027-01-01 #5831 "Group: the search for who said something finds messages that use a short form such as VM".
- **Differs:** Only the session monitor wrote the reminder and only the resume path used it. The protection of folders is separate. The list without any pick already kept the word matches. With one pick, all of them were dropped.

## Constitution check

Checked for each change by 1 January 2027 (one check for the retired reminder; one check for the source search), every run completed; every point is answered in the member's record: One completed check for the retired reminder against 113 standards with one question, answered in the record, One completed check for the source search against 113 standards with five possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Instar stops collecting folder details for an optional resume note

- **Harm:** The monitor repeatedly checked project folders and saved branch details. In the resumes reviewed, none of those records produced a reminder.
- **Smallest change:** Remove the folder lookup, saved reminder and setting from the session monitor and resume path. Delete src/core/SessionBuildContextStore.ts because the reminder was its only consumer. Delete tests/unit/session-build-context-store.test.ts because it tested only that store. The resume and configuration tests remain.
- **Left out on purpose:** Ordinary resume instructions, recovery when a conversation cannot reopen and protection for unfinished work remain in place.

### Summary of the change

Retire the optional working folder reminder and its background collection. Preserve normal resume behavior and compatibility with older settings.

### Decision-point inventory

The loader ignores the old setting. The monitor skips the folder lookup. A previously saved record cannot insert a reminder.

### 1. Over-block

No session loses permission to reopen or use its working folder.

### 2. Under-block

The separate checks that protect a worktree with unfinished changes still apply.

### 3. Level-of-abstraction fit

Simplest sound route: The session manager stops collecting the record and no longer reads it during resume.

### Framework generality

Session monitoring is shared across frameworks. Each framework still uses its normal resume command.

### 4. Signal and authority

The existing rules for reopening sessions, protecting worktrees and writing machine state remain in force. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new decision is delegated to a model. The existing resume path still handles a failed reopen.

### 5. Interactions

Shared pane reads still return the process number and recent text. The legacy state classification and existing cleanup of the old shared key remain.

### 6. External surfaces

The change removes an optional sentence from the text supplied to the agent when resuming work.

### 7. Multi-machine posture

An updated machine ignores its saved reminder. An older machine can still use its own records until updated. Existing per-machine records stay on disk.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The monitor no longer collects project details for an unused reminder. The reviewed resume records reported that no usable folder note was available. The old reader returned the ordinary message without adding a note in that case.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change removes recurring work. Reverting this commit restores the original reader and writer. Existing per-machine records are left in place.

### Evidence pointers

tests/unit/config-loadconfig.test.ts, tests/integration/session-build-context-respawn.test.ts and tests/e2e/session-management-e2e.test.ts. The reviewed resume records reported that no usable folder note was available. The old reader returned the ordinary message without adding a note in that case.

### Seen before

- **Searched:** Session startup, monitoring, resume handling, saved folder records and the configuration loader.
- **Found:** Only the session monitor wrote the reminder and only the resume path used it. Worktree protection is separate.
- **Differs:** The agent no longer collects these folder details or inserts the reminder.

### Constitution check

The December 30 review checked 113 standards and raised two questions.

1. What did the records prove? The previous reader recorded a missing or unsuitable folder record immediately before returning the original message. It recorded a successful match immediately before adding a note. The retained records showed the former and no matches. This establishes that those resumes received no note. It cannot tell us whether a note would have helped. The release text now makes that distinction.

2. What happens to someone who enabled the option? The approved retirement covers this optional reminder, including enabled installations. The lifecycle test demonstrates that a recent matching record could previously produce a note. After the update that hint disappears. No session is stopped, delayed or asked for permission. Reopening, normal recovery instructions and the separate worktree safeguards remain. The existing record stays on disk. Reverting the change restores the reader and writer.

The December 31 review checked 113 standards and found no issues. On January 1 the third review checked 113 standards and raised one question under standard 103, Boundaries Come From Governance, Not Self-Declaration.

The direction to simplify routine work while preserving reliable recovery led to a feature retirement review. Project Alignment cleared the folder reminder on December 30 after checking its origin. The release owner then narrowed the removal to this reminder alone. The reason was repeated background collection with no usable hint in the reviewed resumes. That evidence cannot establish that every valid hint would be useless. An installation that enabled the option loses the extra note even with a recent matching record. The release note now says so explicitly. No safety restriction is added. The agent can still open the folder, resume the conversation and recover unfinished edits. The separate safeguards for unfinished work stay in place.

### Second-pass review

**Reviewer:** Instar Agent Management reviewed the source independently on December 30, 2026. Codex builder g wrote the patch.

**Verdict:** PASS on the code. The reviewer found that the loader reads the neighboring session limit and ignores the retired setting. Server startup and the session manager were the only callers of the store. The remaining write classifications cover legacy files. The deleted assertions exercised the retired store and its private probes. The ordinary resume message, the fallback after a failed reopen and separate protection for unfinished work remain intact.

The review covers the source on 9fa62cfc. The reviewer requested a final check for callers and a comparison of the two intended failures with the corresponding passing results.

On December 30 the release preparer compared the revised head with the reviewed source. Only a test stub for the removed monitor method changed. The source is identical. The base still called the saved folder reader during maintenance and inserted the saved note on resume. Both assertions failed as planned and passed with the reviewed change. The current source has no new caller of the retired store.

On December 31 the release preparer compared the new fix and test changes on 0e6afaf7 against the December 30 versions. Every added and removed line matches. The only remaining source references to the retired store are comments in the write classification registry. The earlier review covers the same changes. The replacement package goes to the reader again.

On January 1 the release preparer compared the source and test changes on release 1.3.3175 with the December 31 versions. Every added and removed line matches in both comparisons. The release had already removed a neighboring setting. The joined change leaves it absent and removes only the folder reminder entry from that list. A search found only two comments about the old store in the registry for legacy records. The replacement package goes back to Instar Agent Management for independent review.

Tier 1. Runtime file: src/core/SessionManager.ts, src/commands/server.ts, src/core/SessionBuildContextStore.ts, src/core/types.ts, src/core/devGatedFeatures.ts and src/data/feature-ladders.json. Test file: tests/unit/config-loadconfig.test.ts, tests/integration/session-build-context-respawn.test.ts and tests/e2e/session-management-e2e.test.ts.

- **Harm removed.** The monitor repeatedly checked project folders and saved branch details. In the resumes reviewed, none of those records produced a reminder.
- **Smallest change.** Remove the folder lookup, saved reminder and setting from the session monitor and resume path. Delete src/core/SessionBuildContextStore.ts because the reminder was its only consumer. Delete tests/unit/session-build-context-store.test.ts because it tested only that store. The resume and configuration tests remain.
- **Left out on purpose.** Ordinary resume instructions, recovery when a conversation cannot reopen and protection for unfinished work remain in place.
- **Over-block and under-block.** A conversation with a recent matching folder record no longer receives that extra hint.
- **Failure.** If the previous conversation cannot reopen, the existing fallback still starts a new conversation with the recovery instructions.
- **Does the server wait?** No delay or retry is added to a resume.
- **Layer and authority.** The existing rules for reopening sessions, protecting worktrees and writing machine state remain in force. See docs/signal-vs-authority.md.
- **Multi-machine posture.** An updated machine ignores its saved reminder. An older machine can still use its own records until updated. Existing per-machine records stay on disk.
- **External surfaces.** The change removes an optional sentence from the text supplied to the agent when resuming work.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** Session startup, monitoring, resume handling, saved folder records and the configuration loader.
- **Found:** Only the session monitor wrote the reminder and only the resume path used it. Worktree protection is separate.
- **Differs:** The agent no longer collects these folder details or inserts the reminder.

### Constitution check

The December 30 review checked 113 standards and raised two questions.

1. What did the records prove? The previous reader recorded a missing or unsuitable folder record immediately before returning the original message. It recorded a successful match immediately before adding a note. The retained records showed the former and no matches. This establishes that those resumes received no note. It cannot tell us whether a note would have helped. The release text now makes that distinction.

2. What happens to someone who enabled the option? The approved retirement covers this optional reminder, including enabled installations. The lifecycle test demonstrates that a recent matching record could previously produce a note. After the update that hint disappears. No session is stopped, delayed or asked for permission. Reopening, normal recovery instructions and the separate worktree safeguards remain. The existing record stays on disk. Reverting the change restores the reader and writer.

The December 31 review checked 113 standards and found no issues. On January 1 the third review checked 113 standards and raised one question under standard 103, Boundaries Come From Governance, Not Self-Declaration.

The direction to simplify routine work while preserving reliable recovery led to a feature retirement review. Project Alignment cleared the folder reminder on December 30 after checking its origin. The release owner then narrowed the removal to this reminder alone. The reason was repeated background collection with no usable hint in the reviewed resumes. That evidence cannot establish that every valid hint would be useless. An installation that enabled the option loses the extra note even with a recent matching record. The release note now says so explicitly. No safety restriction is added. The agent can still open the folder, resume the conversation and recover unfinished edits. The separate safeguards for unfinished work stay in place.

### Framework generality

Session monitoring is shared across frameworks. Each framework still uses its normal resume command.

## Member: The search for who said something keeps the word matches behind the messages a model picked

- **Harm:** A person asked who set something up. The search had found the right message, but the model picked others, and only its picks were shown. So the right message could be missing from the answer, and nothing said that more had been found.
- **Smallest change:** one file, three places. The word matches stay behind the picks, each marked as no proof, and ten are shown instead of six. No prompt, no rule about who counts as sender, no setting and no further model call.
- **Left out on purpose:** messages that never get among the forty the model chooses from, above all those that share no word with the question or its rewordings; the wording under a pick; and the automatic check of quotes, which uses another function.

### Summary of the change

The search keeps the word matches behind the picks of the model, marked as no proof, and shows ten of them instead of six.

### Decision-point inventory

None that allows or stops anything.

### 1. Over-block

Nothing is held.

### 2. Under-block

A shown message can still be the wrong one, and a longer list holds more such messages. Each word match carries the line that it is no proof. In a comparison with questions nobody had a source for, the longer list made no further question misleading.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that puts candidates and ranking together for a question of a person.

### Framework generality

No framework difference. Picks come from the model of whichever engine the agent has. Without a model the word matches are shown, as before.

### 4. Signal and authority

The model keeps its say about what comes first. It no longer decides what is left out. Who may see a message is decided before, by the same check as today. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The same model with the same questions picks. Its picks no longer remove the rest.

### 5. Interactions

The automatic check of quotes and the daily audit use another function and are not changed.

### 6. External surfaces

GET /attribution/find returns up to thirteen suggestions: up to three picks, then up to ten word matches with the mark that exists already. No new route, field, setting or sentence.

### 7. Multi-machine posture

The computer that is asked puts the list together. Another computer only sends its candidates, in the same form as before, so an older version there changes nothing.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A pick of the model no longer removes the word matches: up to ten of them stay behind it. Further ones are still left out. This is shown in tests with invented messages. Whether more questions find their message is not shown yet; real searches follow the installation. Live searches are measured only after the installation. Then three questions written down before are asked ten times each, one at a time. Counted is how often the expected message is among those shown; nine of ten is the goal. One of them shares almost no word with its message and is expected to miss.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer that repeats, no start and no repeat is added.

### Evidence pointers

tests/unit/attribution/findSources.test.ts, tests/integration/attribution-routes.test.ts. Live searches are measured only after the installation. Then three questions written down before are asked ten times each, one at a time. Counted is how often the expected message is among those shown; nine of ten is the goal. One of them shares almost no word with its message and is expected to miss.

### Seen before

- **Searched:** every user of this list, the tests that pin its length, and the open changes that touch the same file.
- **Found:** the list without any pick already kept the word matches. With one pick, all of them were dropped.
- **Differs:** a pick no longer removes the rest. It stands first, and the word matches follow with their mark.

### Constitution check

One completed run on 1 January 2027 on this record, 113 standards, five possible points, answered here:

1. **Recall Is by Meaning, Not by Word-Match** (a message in quite different words stays out of reach). True, and not changed here. The model rewords the question before the search, but a message that shares no word with the question or its rewordings never reaches the model. The record says so, and a change to the rewording is being worked on separately.
2. **Judgment Within Floors** (the model chooses from forty). That limit is older and is not touched. In the comparison every try that missed had its message outside these forty, so this is where more can be won. That belongs to the same separate change.
3. **Judgment Within Floors** (three picks and ten word matches). Ten is a choice, not a derived limit. With stored answers of the model, six places were too few in some tries and ten were enough. Each message takes up to six hundred signs, so the list needs an end. A name, a place, a day or a conversation in the question narrows it.
4. **Never Silently Cut the Data a Decision Depends On** (six hundred signs of each message). Older and not touched. Each message carries its source mark, and the whole message can be opened with it.
5. **Verify the State, Not Its Symbol** (the conclusion claimed more than is shown). Right, and changed: it now says that up to ten word matches stay, that further ones are left out, and that a gain on real questions is not shown yet.

### Second-pass review

**Reviewer:** Small Failures Big Delays, a session that did not write the change, on 1 January 2027.

**Verdict:** PASS on the code

1. A pick cannot appear twice or lose its place. Rows are unique before the ranking, the picks are made unique, and the word matches leave out every picked message. Picks come first, in the order of the model.
2. Every row behind the picks carries the mark. It is written at this place, so the answer of another computer cannot replace it. As before, rows carry no mark when the ranking did not answer; there the warning says it.
3. Three older tests expect something else now, and each of these changes is wanted: three picks still come first, the order of the word matches is the same with more rows behind, and the test about the time still shows that the ranking arrived.
4. The longer list can hurt only by its length: up to thirteen messages, each at most six hundred signs.
5. A second session compared the installed and the new search on a fixed set of other questions, with the same model answers for both. No message was lost and none was gained. In the tries that missed, the right message was not among the forty the model gets, and this change does not touch that.
6. This is a reading. The test runs are listed apart.

Tier 1. Runtime file: src/core/attribution/sourceLookup.ts (the number of word matches, and the list that is returned when a model has picked). Test file: tests/unit/attribution/findSources.test.ts, tests/integration/attribution-routes.test.ts.

- **Harm removed.** A person asked who set something up. The search had found the right message, but the model picked others, and only its picks were shown. So the right message could be missing from the answer, and nothing said that more had been found.
- **Smallest change.** One file, three places. The word matches stay behind the picks, each marked as no proof, and ten are shown instead of six. No prompt, no rule about who counts as sender, no setting and no further model call.
- **Left out on purpose.** Messages that never get among the forty the model chooses from, above all those that share no word with the question or its rewordings; the wording under a pick; and the automatic check of quotes, which uses another function.
- **Over-block and under-block.** None. The search stops nothing.
- **Failure.** As before. A late rewording leaves the words of the question alone, and a late ranking leads to the word matches; the answer says so in both cases.
- **Does the server wait?** Unchanged. The same two model questions within the same limit.
- **Layer and authority.** The model keeps its say about what comes first. It no longer decides what is left out. Who may see a message is decided before, by the same check as today. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that is asked puts the list together. Another computer only sends its candidates, in the same form as before, so an older version there changes nothing.
- **External surfaces.** GET /attribution/find returns up to thirteen suggestions: up to three picks, then up to ten word matches with the mark that exists already. No new route, field, setting or sentence.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: with the installation; no setting has to be changed. It works wherever the search itself is on

### Seen before

- **Searched:** every user of this list, the tests that pin its length, and the open changes that touch the same file.
- **Found:** the list without any pick already kept the word matches. With one pick, all of them were dropped.
- **Differs:** a pick no longer removes the rest. It stands first, and the word matches follow with their mark.

### Constitution check

One completed run on 1 January 2027 on this record, 113 standards, five possible points, answered here:

1. **Recall Is by Meaning, Not by Word-Match** (a message in quite different words stays out of reach). True, and not changed here. The model rewords the question before the search, but a message that shares no word with the question or its rewordings never reaches the model. The record says so, and a change to the rewording is being worked on separately.
2. **Judgment Within Floors** (the model chooses from forty). That limit is older and is not touched. In the comparison every try that missed had its message outside these forty, so this is where more can be won. That belongs to the same separate change.
3. **Judgment Within Floors** (three picks and ten word matches). Ten is a choice, not a derived limit. With stored answers of the model, six places were too few in some tries and ten were enough. Each message takes up to six hundred signs, so the list needs an end. A name, a place, a day or a conversation in the question narrows it.
4. **Never Silently Cut the Data a Decision Depends On** (six hundred signs of each message). Older and not touched. Each message carries its source mark, and the whole message can be opened with it.
5. **Verify the State, Not Its Symbol** (the conclusion claimed more than is shown). Right, and changed: it now says that up to ten word matches stay, that further ones are left out, and that a gain on real questions is not shown yet.

### Framework generality

No framework difference. Picks come from the model of whichever engine the agent has. Without a model the word matches are shown, as before.
