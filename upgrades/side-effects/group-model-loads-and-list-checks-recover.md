# Side-Effects Review — Group: a failed model load is tried again, and an unchanged list passes its check

**Version / slug:** `group-model-loads-and-list-checks-recover`

**Change class:** correction — corrects: observed: After one failed load of the small search model every later search by meaning got the same old error until the server restarted, shown on 30 December 2026 by a test on the main branch.; The check of the saved list of abilities failed although nobody had changed the list, shown on 30 December 2026 by a test on the main branch. — surface: src/memory/EmbeddingProvider.ts, the search by meaning over conversations and memory and src/security/ManifestIntegrity.ts and the warning in the server log

1. **Harm, one per member:** (1) One short disturbance, for example no network while the model is fetched, switches the search by meaning off until the next restart of the server. Nobody is told that a restart would help. How often this happens was not counted. (2) The server log warns that the list of abilities does not match its signature although nobody touched it. A warning that comes for an unchanged list says nothing about a changed one. How often it was written was not counted.
2. **Smallest change:** (1) The attempt is forgotten when it is over. After the first failure the next search may load again at once, after a second one in a row at most once a minute, and only when the model is needed. LIVE: after the installation; then the next failed load in the server log is looked at for a second attempt. (2) What is signed is now exactly what is saved: the list is brought into its stored form before the signature is made. LIVE: after the installation; then the server log is looked at behind the next renewal of the list.
3. **Left out:** (1) No timer that loads by itself, no time limit for one load, and no change to the repair of a broken model file, which happens once per version. (2) The kind of signature, its key and the form of the file stay. What happens after a warning stays too: it is written to the log and nothing is refused.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A failed load of the search model is tried again | group-model-loads-and-list-checks-recover.md | upgrades/side-effects/model-loads-and-list-checks-recover.eli16.md |
| The saved list of abilities passes its own check | group-model-loads-and-list-checks-recover.md | upgrades/side-effects/model-loads-and-list-checks-recover.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both end a fault of the server that stayed until a restart or came back with every renewal, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the search model no setting is added. For the signed list no setting is added.

## Side-effects questions

1. **Over-block:** After two failures in a row a search within the minute may not load, although the cause may just be gone. A search by words stays possible. Nothing is refused, before and after. A list signed by the older version still brings one warning until it is renewed.
2. **Under-block:** One attempt has no time limit of its own, before and after this change, and searches that wait for it wait until it ends. The check reports a changed list and does not prevent the change, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The search model gives no permission. The signed list gives no permission, and its key is not touched. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The index of conversations keeps its own growing wait, and a try within the minute counts there as a failed one, as today. The list of abilities is the only list signed this way, and the job that renews it is unchanged.
6. **External surfaces:** The fault report no longer says that the search by words stays for the whole life of the process; One warning in the server log comes less often.
7. **Multi-machine posture:** Each computer loads its own copy of the model and counts its own failures. Each computer signs its own list with its own key; nothing is copied.
8. **Rollback cost:** revert the commit, or one member's files. After a revert a failed load keeps the search by meaning off until the restart again. Nothing is stored. After a revert the saved list stays valid for the older version until that version signs it again.

## Framework generality

The search model runs inside the server and is the same for every engine. The signed list is made by the server and is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added; a load happens only when the model is needed.

## Tests

- With the new tests on the program as it was exactly three of 34 cases of the two test files fail. One of the three ends in the old error itself: the second call returns the first failure instead of loading again. The other two fail on their assertion. With the change 19080 cases of 132 files pass on a Linux machine and a Mac.
- With the new tests on the program as it was exactly two of 151 cases of the two test files fail. With the change 18906 cases of 118 files pass on a Linux machine and a Mac.

## 6b. Operator-surface quality

No page changes for the search model. No page changes for the signed list.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added; a load happens only when the model is needed. The search model is loaded only on demand: one free second try, then at most one load a minute; a success ends the count. The signed list adds no repeat; the renewal that runs today signs the old list anew.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A failed load of the search model is tried again: Earlier landed changes: none near. Words searched: search, tried, loads, load, initialize, theirs, minute, broken.
  - The saved list of abilities passes its own check: 2026-12-25 #5269 "The abilities list names how a stored memory is removed".
- **Differs:** The index of conversations waited longer after each failure already but met the same kept error every time; this limit holds for every caller. An earlier change took a comparison out of the job that renews the list; the signature itself was not repaired by it.

## Constitution check

Checked for each change by 31 December 2026 (one check for the search model; one check for the signed list), every run completed; every point is answered in the member's record: One completed check for the search model with four points, all answered in the record, One completed check for the signed list with one point, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A failed load of the search model is tried again

- **Harm:** one short disturbance, for example no network while the model is fetched, switches the search by meaning off until the next restart of the server. Nobody is told that a restart would help. How often this happens was not counted.
- **Smallest change:** the provider forgets an attempt when it is over. After the first failure the next search may load again at once. After a second failure in a row it loads at most once a minute, and only when the model is needed.
- **Left out on purpose:** a timer that loads by itself, a time limit for one load, the once-per-version repair of a broken model file, a search by words in place of a failed look into the memory, and unloading after a quiet time.

### Summary of the change

initialize() keeps the running attempt only while it runs. The caller that started it clears it at the end, and only if no newer attempt has taken its place. The last failure is kept with a time from which the next load is allowed: at once after the first, 60 seconds after each further one, measured with the monotonic clock. A success clears it. All callers of one provider share this limit.

### Decision-point inventory

One is added: whether a search may start a load now. It depends only on the number of failures in a row and on the time since the last one.

### 1. Over-block

After two failures in a row a search within the minute is not allowed to load, although the cause may just be gone. A search by words stays possible, and the wait ends after a minute.

### 2. Under-block

One attempt has no time limit of its own, before and after this change. Searches that wait for an attempt wait until it ends.

### 3. Level-of-abstraction fit

Simplest sound route: the one function through which every caller loads the model.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The search model runs inside the server and is not one of theirs.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The index of conversations keeps its own growing wait. When it asks within the minute, it gets the kept error, which counts as a failed try, as today. The repair of a broken model file still happens once per version.

### 6. External surfaces

The text of the fault report no longer says that the search by words stays for the whole life of the process.

### 7. Multi-machine posture

Each machine loads its own copy of the model and counts its own failures. Nothing is copied to another machine.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

One failed load no longer switches the search by meaning off for the life of the server, and a lasting fault cannot make it load at every search. On the main branch exactly 3 of the 34 cases in the two test files fail: the next search does not load again, the loads of a lasting fault cannot be counted because there is only one, and the index never tries a second time. One of the three ends in the old error itself: the second call returns the first failure instead of loading again. The other two fail on their assertion. With the change all 34 pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The rate of loads is bounded: one free retry, then one a minute at most, and none when nothing needs the model. Their number has no fixed end while a fault lasts. A success ends the count.

### Evidence pointers

tests/unit/EmbeddingProvider-idle-unload.test.ts and tests/unit/conversation-meaning-search.test.ts. On the main branch exactly 3 of the 34 cases in the two test files fail: the next search does not load again, the loads of a lasting fault cannot be counted because there is only one, and the index never tries a second time. One of the three ends in the old error itself: the second call returns the first failure instead of loading again. The other two fail on their assertion. With the change all 34 pass.

### Seen before

- **Searched:** every caller of the provider, the other places that keep a started load, and open changes on the same file.
- **Found:** the provider kept the failed attempt and gave its error to every later caller. The index of conversations already waits longer after each failure, but it met the same kept error each time.
- **Differs:** the growing wait of the index limits only its own tries. This limit holds for every caller of the model.

### Constitution check

One run on 31 December 2026, completed on this record against 113 standards, four possible points. Each is answered here.

- **The free retry and the minute have no measurement behind them.** True: both values are chosen, not measured. They bound the cost of a load, not a decision of an agent. Before this change the wait had no end at all, and a search by words is possible at any time.
- **Tries without an end while a fault lasts, named twice.** The rate is bounded and the number is not, on purpose: a stop for good after some failures is the fault that this change repairs. The provider has no timer of its own. The index of conversations, which asks without a person, keeps its own wait, which doubles after each failure up to ten minutes. Searches and new memories can ask more often, and for them the minute is the limit.
- **The repair of a broken model file happens once per version.** Not changed here.

**Simplest route.** Forgetting the attempt alone would be enough for a short disturbance. The minute was added because with a lasting fault every search would otherwise load again.

### Second-pass review

**Reviewer:** echo-context-budget-layered-summaries, not the author
**Verdict:** PASS on the code, no change asked

- After the first failure one immediate retry is allowed, then one attempt a minute, counted from the end of the failed attempt. The callers in the memory store go through the same function of the same provider; in between they get the kept error at once.
- Waiting callers share one attempt and its error. The caller that started it clears it, and an older attempt cannot clear a newer one.
- The index of conversations keeps its growing wait. An early try can meet the kept error within the minute and counts as a failed one, as today.
- A lasting fault can be reported once per attempt instead of once per process. The limits on these reports stay.
- Limit named by the reviewer: a load has no time limit of its own, before and after this change, so about once a minute the searches that wait for an attempt wait as long as it takes to fail.
- The reviewer read the difference against the sources and ran nothing. The runs stand below as evidence of their own.

Tier 1. Runtime file: src/memory/EmbeddingProvider.ts. Test file: tests/unit/EmbeddingProvider-idle-unload.test.ts and tests/unit/conversation-meaning-search.test.ts.

- **Harm removed.** One short disturbance, for example no network while the model is fetched, switches the search by meaning off until the next restart of the server. Nobody is told that a restart would help. How often this happens was not counted.
- **Smallest change.** The provider forgets an attempt when it is over. After the first failure the next search may load again at once. After a second failure in a row it loads at most once a minute, and only when the model is needed.
- **Left out on purpose.** A timer that loads by itself, a time limit for one load, the once-per-version repair of a broken model file, a search by words in place of a failed look into the memory, and unloading after a quiet time.
- **Over-block and under-block.** After two failures in a row a search within the minute gets the old error, although the cause may just be gone. The wait is at most one minute.
- **Failure.** A failed load is still an error for everybody who waited for it. The search over conversations then says that searching by meaning is not available and offers the search by words. The look into the memory before a prompt finds nothing in that case and does not turn to words by itself. Both are as before. A lasting fault can now be reported once per attempt instead of once per process; the limits on such reports stay.
- **Does the server wait?** A search that starts a load waits for it, as today. With a lasting fault that can now happen about once a minute instead of once in the life of the server.
- **Layer and authority.** No authority changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine loads its own copy of the model and counts its own failures. Nothing is copied to another machine.
- **External surfaces.** The text of the fault report no longer says that the search by words stays for the whole life of the process.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** every caller of the provider, the other places that keep a started load, and open changes on the same file.
- **Found:** the provider kept the failed attempt and gave its error to every later caller. The index of conversations already waits longer after each failure, but it met the same kept error each time.
- **Differs:** the growing wait of the index limits only its own tries. This limit holds for every caller of the model.

### Constitution check

One run on 31 December 2026, completed on this record against 113 standards, four possible points. Each is answered here.

- **The free retry and the minute have no measurement behind them.** True: both values are chosen, not measured. They bound the cost of a load, not a decision of an agent. Before this change the wait had no end at all, and a search by words is possible at any time.
- **Tries without an end while a fault lasts, named twice.** The rate is bounded and the number is not, on purpose: a stop for good after some failures is the fault that this change repairs. The provider has no timer of its own. The index of conversations, which asks without a person, keeps its own wait, which doubles after each failure up to ten minutes. Searches and new memories can ask more often, and for them the minute is the limit.
- **The repair of a broken model file happens once per version.** Not changed here.

**Simplest route.** Forgetting the attempt alone would be enough for a short disturbance. The minute was added because with a lasting fault every search would otherwise load again.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The search model runs inside the server and is not one of theirs.

## Member: The saved list of abilities passes its own check

- **Harm:** the server log warns that the list of abilities does not match its signature although nobody touched it. A warning that comes for an unchanged list says nothing about a changed one. How often it was written was not counted.
- **Smallest change:** what is signed is now exactly what is saved. One line brings the list into its stored form before the signature is made.
- **Left out on purpose:** the kind of signature, its key, the form of the file, and what happens after a warning: it is written to the log and nothing is refused, as before.

### Summary of the change

computeHmac() passes the list through JSON once before it sorts and signs it. Fields without a value fall away, and in a row they become null, exactly as in the saved file. A list read from disk has no such fields, so its check gives the same result as before, and a signature that was valid stays valid, also after going back to the older version.

### Decision-point inventory

None is added.

### 1. Over-block

Nothing is refused, before and after. A list signed by the older version still brings the warning until its next renewal.

### 2. Under-block

The check reports a change and does not prevent it, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that both signing and checking use.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The list is made by the server.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list of abilities is the only list signed this way. The job that renews it is unchanged.

### 6. External surfaces

One warning in the server log comes less often.

### 7. Multi-machine posture

Each machine signs its own list with its own key. Nothing is copied to another machine.

### 8. Rollback cost

Revert the commit. The saved list stays valid for the older version until that version signs it again.

### Conclusion

An unchanged list passes its check, a changed one does not, and nothing is refused because of either. On the main branch exactly 2 of the 151 cases in the two test files fail: a list with empty fields does not pass its own check after saving, and renewing a list signed by the older version does not end the warning. With the change all 151 pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No repeat, start or timer is added. The renewal that runs today signs the old list anew.

### Evidence pointers

tests/unit/manifest-integrity.test.ts and tests/unit/capability-mapper-advanced.test.ts. On the main branch exactly 2 of the 151 cases in the two test files fail: a list with empty fields does not pass its own check after saving, and renewing a list signed by the older version does not end the warning. With the change all 151 pass.

### Seen before

- **Searched:** every place that signs or checks this list, and earlier changes on both.
- **Found:** an earlier change took a comparison out of the job that renews the list, because the job compared the list with a copy it had just saved. It did not touch the signature.
- **Differs:** this change repairs the check itself, not the report of the job.

### Constitution check

One run on 31 December 2026, completed on this record against 113 standards, one possible point. It is answered here.

- **The evidence rests on two test files and not on a running server.** One of the cases goes the whole way that the server goes: the real mapper checks the saved file, renews it, saves it, and checks it again, with a real key and a real file in a folder of its own. It fails before the change and passes with it. A running server was not looked at, and the record does not claim it.

**Simplest route.** One line in the function that signing and checking share. Leaving the empty fields out where the list is made would repair this list only until the next empty field.

### Second-pass review

**Reviewer:** echo-context-budget-layered-summaries, not the author
**Verdict:** PASS on the code, no change asked

- What is signed is what is saved. A list read from disk has no field without a value, so its check gives the same result as before, and a valid older signature stays valid, also after going back to the older version.
- A list that the older version signed with such fields gives one warning at a renewal and is then signed anew. A look for differences reads the list without saving it and can repeat the warning before the next renewal. The record says it this way at the reviewer's request.
- Nothing is refused: a list that does not match is only noted in the log and is used as before.
- The reviewer read the difference against the sources and ran nothing. The runs stand below as evidence of their own.

Tier 1. Runtime file: src/security/ManifestIntegrity.ts. Test file: tests/unit/manifest-integrity.test.ts and tests/unit/capability-mapper-advanced.test.ts.

- **Harm removed.** The server log warns that the list of abilities does not match its signature although nobody touched it. A warning that comes for an unchanged list says nothing about a changed one. How often it was written was not counted.
- **Smallest change.** What is signed is now exactly what is saved. One line brings the list into its stored form before the signature is made.
- **Left out on purpose.** The kind of signature, its key, the form of the file, and what happens after a warning: it is written to the log and nothing is refused, as before.
- **Over-block and under-block.** A list that the older version signed gives a warning until it is renewed. Renewing gives one warning and signs it anew. A look that only compares and saves nothing can repeat the warning before that.
- **Failure.** If the list cannot be signed, it is saved without a signature, as before.
- **Does the server wait?** No. The list is put into its stored form once more when it is signed or checked.
- **Layer and authority.** No authority changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine signs its own list with its own key. Nothing is copied to another machine.
- **External surfaces.** One warning in the server log comes less often.
- **Rollback.** Revert the commit. The saved list stays valid for the older version until that version signs it again.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that signs or checks this list, and earlier changes on both.
- **Found:** an earlier change took a comparison out of the job that renews the list, because the job compared the list with a copy it had just saved. It did not touch the signature.
- **Differs:** this change repairs the check itself, not the report of the job.

### Constitution check

One run on 31 December 2026, completed on this record against 113 standards, one possible point. It is answered here.

- **The evidence rests on two test files and not on a running server.** One of the cases goes the whole way that the server goes: the real mapper checks the saved file, renews it, saves it, and checks it again, with a real key and a real file in a folder of its own. It fails before the change and passes with it. A running server was not looked at, and the record does not claim it.

**Simplest route.** One line in the function that signing and checking share. Leaving the empty fields out where the list is made would repair this list only until the next empty field.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The list is made by the server.
