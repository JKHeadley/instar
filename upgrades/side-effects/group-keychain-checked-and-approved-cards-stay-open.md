# Side-Effects Review — Group: saving a key checks its keychain first, and an approved card stays open until its result is recorded

**Version / slug:** `group-keychain-checked-and-approved-cards-stay-open`

**Change class:** correction — corrects: observed: on 28 December 2026 a Mac requested a password when a store could find no keychain, and in a test a Work Board card closed right after its Approve tap on evidence written before the tap — surface: unattended writes to the keychain of a Mac, and Work Board cards

1. **Harm, one per member:** (1) A Mac asked for a password during an unattended save when no keychain was available. Which program had asked was never identified. (2) An agent could write its evidence while a card still waited for approval, and close the card right after the tap. Work that never happened could then read as done. This was shown in a test and not seen on a real board.
2. **Smallest change:** (1) Each place names the keychain it means, and checks without a dialog that it exists before it stores or deletes. LIVE: on with the installation. (2) A claim that a card is done is refused while the newest evidence on a finished item is older than the approval in force. The refusal names the items and says what to do. LIVE: on with the installation.
3. **Left out:** (1) Stays as it is: the search list, the keychain for signing, what is stored, and where. An entry that lies elsewhere is not moved or made anew. (2) A judgment whether the evidence is true. Stays as it is: a person can confirm a card as done at any time, and a card that is already closed stays closed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A program that stores or deletes a credential on a Mac names the keychain and checks first that it exists | group-keychain-checked-and-approved-cards-stay-open.md | upgrades/side-effects/keychain-checked-and-approved-cards-stay-open.eli16.md |
| An approved card on the Work Board stays open until its result is recorded | group-keychain-checked-and-approved-cards-stay-open.md | upgrades/side-effects/keychain-checked-and-approved-cards-stay-open.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one checks the keychain before a key is saved or removed, and one keeps an approved card open until its result is recorded, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the keychain a revert does. For the approved card a revert does.

## Side-effects questions

1. **Over-block:** When the destination cannot be confirmed, nothing is stored or deleted. An entry whose place cannot be read cannot be changed until it can. A machine whose clock runs behind has to record its evidence once more, and so does work done under an earlier approval.
2. **Under-block:** A locked keychain can still ask for the password, and a keychain may lock or change after the check. Evidence from a machine whose clock runs ahead can count although it was written shortly before the tap.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody gains a right; a store or delete can only be left out. The comparison grants nothing; the approval stays with the person. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The other machines and the stored content are not touched. A delivery writes its evidence right before its claim, so it closes an approved card as before. The wait cards of the Chief of Staff are not compared.
6. **External surfaces:** A save stops when the keychain cannot be confirmed; buttons and addresses stay as they are; One more refusal when an agent calls a card done too early.
7. **Multi-machine posture:** Only the Mac on which the program runs; nothing is copied between machines. The check runs where the claim is written; how stored records decide a status does not change.
8. **Rollback cost:** revert the commit, or one member's files. The places store without naming a keychain again. Stored entries stay. A card can close on earlier evidence again. Nothing stored changes.

## Framework generality

The same for every engine; the step sits below the sessions. The rule sits in the server and holds for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The keychain, on 28 December 2026: without the change 35 of 92 cases of the new tests fail on a Mac, 18 of them on what they check and 17 on other errors, and with it all pass.
- The approved card, on 28 December 2026: exactly the seven planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. The pages look the same.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No timer and no repeat. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The places relied on the keychain that the Mac chose by itself. The claim did not look at the time of the approval.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the keychain; one run for the approved card), every run completed; every point is answered in the member's record: One completed run for the keychain on 28 December 2026, 113 standards and three points, all are answered in its record, One completed run for the approved card on 28 December 2026, all points are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Storing or deleting a credential names the keychain

- **Harm:** A Mac asked for a password during an unattended save when no keychain was available. The calling process was never identified.
- **Smallest change:** Check the destination and name it explicitly before storing or removing an entry.
- **Left out on purpose:** Keychain settings, existing access lists, signing and file stores stay unchanged.

### Summary of the change

Use a checked destination for Mac credential writes, vault updates and cleanup. Preserve playbook versions on collision.

### Decision-point inventory

The existing item, status of the lookup and regular file check determine the destination.

### 1. Over-block

A valid entry with an unrecognizable location cannot be updated until its location can be confirmed.

### 2. Under-block

A keychain may lock or change after the check. A failed verification does not undo a completed write.

### 3. Level-of-abstraction fit

Simplest sound route: Choose the keychain when building the command and use that location again for confirmation.

### Framework generality

The destination check applies to Mac keychain operations. Other operating systems keep their existing stores.

### 4. Signal and authority

The existing access lists remain in force. Presence alone does not establish that a key is readable. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The next poll reads the slot again after an unconfirmed asynchronous renewal. The playbook confirms presence only until first use.

### 6. External surfaces

The existing Mac keychain command and playbook are affected. There is no new route or button.

### 7. Multi-machine posture

Each Mac checks its own keychain files. No location travels between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Checking the destination removes one source of unattended prompts. Other causes remain possible. To be looked at after the installation: compare password requests during unattended saves over the next two days. The aim is zero prompts for an absent destination.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new scheduled work. Confirmation and cleanup retries are bounded.

### Evidence pointers

tests/unit/credential-swap-executor.test.ts, tests/unit/global-secret-store.test.ts, tests/unit/mac-keychain-target.test.ts, tests/unit/mac-keychain-write.test.ts, tests/unit/mac-login-destination.test.ts, tests/unit/mac-vault-update.test.ts, tests/unit/sec171-playbook-hmac-stdin.test.ts. To be looked at after the installation: compare password requests during unattended saves over the next two days. The aim is zero prompts for an absent destination.

### Seen before

- **Searched:** login renewals, account swaps, cleanup, vault writes and playbook keys.
- **Found:** a save or removal could leave the destination to the system. A failed lookup could be mistaken for absence.
- **Not a repeat:** previous changes limited routine reads and avoided deleting vault entries before updates. This change checks the destination of writes and removals.
- **Honest limit:** the original caller is unknown. A locked keychain may still prompt.

### Constitution check

One review of the draft on 28 December checked 113 standards and raised three possible findings.

- Judgment within floors. Cleanup retries one transient failure. A second failure leaves a reported temporary copy. Two attempts bound the work and do not guarantee removal. The refusal case checks that the swap is recorded.
- Capacity safety. Each cleanup or asynchronous confirmation can make at most two attempts per operation. Neither schedules itself. A later usage poll starts with a fresh read. The tests count calls during failures.
- Manual work. The existing dialog monitor automatically records prolonged password prompts. The post-installation comparison uses that record. The monitor cannot establish which caller caused a prompt.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the builder.

**Verdict:** PASS on the code on 28 December 2026.

The reviewer checked the destination choice, the second attempt to remove staging and the distinction between an uncertain asynchronous save and a failed synchronous confirmation. The last three changes were comments documenting expected failure paths. The release carry preserves the reviewed lines.

The reviewer confirmed the code pass for the final candidate after checking the classification of the Mac storage helper. The delivery canary code and the runtime change are unchanged.

Tier 1. Runtime file: playbook-scripts/playbook-hmac.py, src/core/CredentialSwapExecutor.ts, src/core/OAuthRefresher.ts, src/core/WorktreeKeyVault.ts, src/core/accountFollowMeCooperativeWipe.ts, src/core/macKeychainTarget.ts, src/core/macKeychainWrite.ts, src/monitoring/CredentialProvider.ts, src/remediation/RemediationKeyVault.ts, src/data/stageBCertifiedSet.ts. Test file: tests/unit/credential-swap-executor.test.ts, tests/unit/global-secret-store.test.ts, tests/unit/mac-keychain-target.test.ts, tests/unit/mac-keychain-write.test.ts, tests/unit/mac-login-destination.test.ts, tests/unit/mac-vault-update.test.ts, tests/unit/sec171-playbook-hmac-stdin.test.ts.

- **Harm removed.** A Mac asked for a password during an unattended save when no keychain was available. The calling process was never identified.
- **Smallest change.** Check the destination and name it explicitly before storing or removing an entry.
- **Left out on purpose.** Keychain settings, existing access lists, signing and file stores stay unchanged.
- **Over-block and under-block.** A missing or unreadable keychain file can stop a save. A locked keychain may still prompt.
- **Failure.** Uncertain destinations stop the change. An unconfirmed asynchronous renewal skips that reading. Cleanup reports a temporary copy left behind after two attempts.
- **Does the server wait?** Existing command time limits apply. Confirmation of an asynchronous renewal and removal of staging may each be retried once.
- **Layer and authority.** The existing access lists remain in force. Presence alone does not establish that a key is readable. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each Mac checks its own keychain files. No location travels between machines.
- **External surfaces.** The existing Mac keychain command and playbook are affected. There is no new route or button.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Active after installation on Mac. No configuration change.

### Seen before

- **Searched:** login renewals, account swaps, cleanup, vault writes and playbook keys.
- **Found:** a save or removal could leave the destination to the system. A failed lookup could be mistaken for absence.
- **Not a repeat:** previous changes limited routine reads and avoided deleting vault entries before updates. This change checks the destination of writes and removals.
- **Honest limit:** the original caller is unknown. A locked keychain may still prompt.

### Constitution check

One review of the draft on 28 December checked 113 standards and raised three possible findings.

- Judgment within floors. Cleanup retries one transient failure. A second failure leaves a reported temporary copy. Two attempts bound the work and do not guarantee removal. The refusal case checks that the swap is recorded.
- Capacity safety. Each cleanup or asynchronous confirmation can make at most two attempts per operation. Neither schedules itself. A later usage poll starts with a fresh read. The tests count calls during failures.
- Manual work. The existing dialog monitor automatically records prolonged password prompts. The post-installation comparison uses that record. The monitor cannot establish which caller caused a prompt.

### Framework generality

The destination check applies to Mac keychain operations. Other operating systems keep their existing stores.

## Member: An approved card stays open until its result is recorded

- **Harm:** An agent could write its evidence while the card still waited for approval, and close the card right after the tap. Work that never happened could then read as done. Shown in a test, not seen on a real board.
- **Smallest change:** A done claim is refused while the newest evidence on a done item is older than the approval in force. The refusal names the items and says what to do. No new field, status, setting or tap.
- **Left out on purpose:** The check does not judge whether evidence is true. Confirm done by a person is never refused by it. A card already closed stays closed.

### Summary of the change

`claimDone` in src/core/WorkBoardService.ts compares the order of the records and answers 409 `result-not-recorded`. The app version closer in src/server/ProjectAppCustomSource.ts writes its own evidence when the card holds none from after the approval.

### Decision-point inventory

May an agent call this card done? Only when each done item holds evidence written after the approval in force.

### 1. Over-block

A machine whose clock runs behind the machine of the tap is refused for evidence it writes within that gap, and records it once more after the gap. Work done under an earlier approval is recorded once more after a new one.

### 2. Under-block

Evidence from a machine whose clock runs ahead can count although it was written shortly before the tap. If a closed card is withdrawn and approved again with the same content, the earlier claim still closes it, as before.

### 3. Level-of-abstraction fit

The one place where an agent claims a card done.

### Framework generality

The rule sits in the server, so it holds for every agent framework.

### 4. Signal and authority

A comparison of recorded facts at the claim. It grants nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A delivery writes its evidence immediately before its claim, so it closes an approved card as before. The app version closer has checked the running version and is exempt from the comparison. The wait cards of the Chief of Staff close on a recorded verdict of their source and are not compared.

### 6. External surfaces

One more refusal on the records route. No screen changes.

### 7. Multi-machine posture

The check runs where the claim is written. How stored records decide a status does not change, so machines on different versions agree about every card.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An approved card closes only with a result recorded after the approval. To be looked at after the installation: whether agents record the result when the refusal asks for it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/unit/WorkBoardService.test.ts, tests/unit/ProjectAppCustomSource.test.ts, tests/integration/work-board-routes.test.ts.

### Seen before

- **Searched:** a Work Board card that closes before its result is recorded, and evidence older than the approval. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** nothing about this fault. The two nearest changes concern which finished cards leave the Work page, and a waiting card that showed answer buttons without their question.
- **Differs:** those change what a page shows. This changes when an agent may call an approved card done.

### Constitution check

The one run checked the change and raised three points.

- Record order is not proof when two clocks differ. That is true in both directions, and both limits are stated above. Clock times would have the same weakness.
- The exemption for server writers rests on their own check. A route cannot ask for it. The wait cards close on a recorded verdict of their source, and the app version closer has just checked that the approved version is running.
- The full queue case uses the existing limit of open approval requests. This change does not set or alter that limit.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change.

**Verdict:** CODE PASS on 28 December 2026 on head 11196124a26156b0c6c8bbb604f17caae5b4308f.

Runtime files: src/core/WorkBoardService.ts and src/server/ProjectAppCustomSource.ts.

- **Harm removed.** The card closed with no result of the approved work on it, so work that never happened could read as done.
- **Smallest change.** `claimDone` refuses with 409 `result-not-recorded` while the newest evidence on a done item is older than the approval in force. The refusal lists the items and says what to do. Evidence written before an approval is stored and shown as before. No new record field, status, setting or tap.
- **Which clock.** The check compares the order numbers of the records, not the times shown on them. Limit: a machine whose clock runs behind the machine of the tap is refused for evidence it writes within that gap after the tap, and has to record it once more after the gap. A unit case covers this.
- **Which approvals.** A tap by any proof, and a board-wide approval that releases the card, are compared. A card approved by the request that created it, and a card that needs no approval, close as before.
- **Second approval.** Evidence written before the approval in force does not count. After an approval is withdrawn and given again, work done under the first one is recorded once more. A unit case covers this.
- **Cards approved before this version.** If their evidence is older than the approval, the refusal of the next done claim tells the agent to record it again. Nothing tells it earlier. A card already closed stays closed.
- **Server writers.** None stays refused for ever:
  - A delivery writes its evidence immediately before its claim. On a waiting card its whole text is kept and the claim is refused as before. A delivery after the approval closes the card. If the card has several items, the others are listed and can be recorded again.
  - The app version closer writes its own evidence when the card holds none from after the approval. It has checked that the approved version is running and tries once per approval, so its own claim is exempt from the comparison. Two unit cases cover early evidence and an approval from a machine whose clock runs ahead.
  - The Chief of Staff wait cards close on a recorded verdict of their source under a fixed record key, so the check does not apply to them.
  - Confirm done by a person is never refused by this check.
- **Under-block.** The check does not judge whether evidence is true. Evidence from a machine whose clock runs ahead can count although it was written shortly before the tap. If a closed card is withdrawn and approved again with the same content, the earlier claim still closes it, as before.
- **Layer and authority.** A comparison of recorded facts at the claim. It grants nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The check runs where the claim is written. How stored records decide a status does not change, so machines on different versions agree about every card.
- **External surfaces.** One more refusal on the records route. No screen changes.
- **Rollback.** Revert the commit. No migration or state repair.

One route case in tests/integration/trust-governed-effects-routes.test.ts changes no behavior. It records that an existing approval, standing or one-time, still runs while the approval queue is full.

### UX Impact

What the user sees: an approved card stays open until its result is recorded, no screen changes, and an agent that claims done too early is told `The evidence on these items is older than the approval of this card`.

### Seen before

- **Searched:** a Work Board card that closes before its result is recorded, and evidence older than the approval. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** nothing about this fault. The two nearest changes concern which finished cards leave the Work page, and a waiting card that showed answer buttons without their question.
- **Differs:** those change what a page shows. This changes when an agent may call an approved card done.

### Constitution check

The one run checked the change and raised three points.

- Record order is not proof when two clocks differ. That is true in both directions, and both limits are stated above. Clock times would have the same weakness.
- The exemption for server writers rests on their own check. A route cannot ask for it. The wait cards close on a recorded verdict of their source, and the app version closer has just checked that the approved version is running.
- The full queue case uses the existing limit of open approval requests. This change does not set or alter that limit.

### Framework generality

The rule sits in the server, so it holds for every agent framework.
