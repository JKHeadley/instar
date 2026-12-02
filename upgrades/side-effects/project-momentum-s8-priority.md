# Side-Effects Review — Project Momentum step 1, slice S8 (priority register, daily suggestions, purpose review reader)

**Version / slug:** `project-momentum-s8-priority`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent subagent, no author context; final verdict Concur (21:46 PT, fourth read)`

## Summary of the change

This is slice S8 of docs/specs/project-momentum-registry-additions.md §2 and the new §2a, built on S7 (#4095). The upgrade note lists the files. It is Tier 2: the owner gets a new daily card, and a model call proposes changes on the owner's behalf. It is dark behind `projectMomentum.enabled`, read live. The spec also gains §2a, which records how the daily purpose review is reused rather than rebuilt. The version built into Instar for every agent is slice S11 (CMT-2422). <!-- tracked: CMT-2422 -->

## Decision-point inventory

- **Does a project need a different priority?** A judgment candidate on the judge lane, with these floors:
  - at most one assessment a day, and one card per assessment;
  - nothing proposed that changes nothing;
  - a refusal isn't repeated without a newer purpose-review concern;
  - an answer that isn't exact JSON is couldn't-check;
  - the arbiter is the owner, who sets the priority with PR 3678's control.
  - A suggestion never becomes the priority.
- **What did the owner answer?** A strict parse of numbers, "all" or "none", plus the tap verdicts: approve means all yes, closing means all no. Anything else asks again and never guesses.

## 1. Over-block

- A suggestion the owner refused is held back until the evidence behind it changes: a different rating, a new missed date, or a change in Momentum's own evidence. A newer copy of the same review doesn't count.
- An answer like "yes to the first" asks again instead of being read as "1".
- At most 60 projects go into one assessment.

## 2. Under-block

- **The model may miss a project that deserves a change.** It's a suggestion surface, and missing one costs nothing beyond today's behaviour.
- **The purpose review is Echo's own files.** The reader trusts their shape: a malformed file is skipped and an unknown rating is dropped. A review older than 36 hours counts as none.
- **The register shows the priority PR 3678 recorded.** It doesn't verify that the owner's write path is closed to others; that stays PR 3678's own hold.

## 3. Level-of-abstraction fit

- The register reads PR 3678's record through the Chief of Staff loop, with the same validation PR 3678's own fold applies, and adds nothing to its write path.
- The card goes through the Work Board service as a server card with one question to the owner. Its id follows the Chief of Staff's wait cards (`wc_` plus a hash); it carries no covers key.
- The model call uses the Momentum queue under its own component (`momentum-priority`), so its six-a-day budget never competes with the judge's calls. It has its own decision point and provenance.

## 4. Signal vs authority compliance

The suggestions are signals for the owner. The service holds no authority over priorities: it can't set one, and the card says so.

## 5. Interactions

- **Work Board:** at most one counted card a day, subject to the board's own daily ceiling and soft budget. If the card is refused, the assessment stays unmarked and its saved suggestions wait. The next pass, every 15 minutes, opens the card from them without a second model call.
- **Model calls:** the `momentum-priority` component allows at most 6 calls and 50 cents a day, inside the Momentum queue's daily cap. A temporary refusal is retried up to four times a day, and the day is then marked couldn't-check.
- **PR 3678:** before it merges, every row reads "priority not available yet" and suggestions treat every project as Normal. After it merges, the same code reads the real values.

## 6. External surfaces

- One new bearer-only route. It is off by default.
- One owner card a day at most.
- Three more replicated record shapes.
- A read of the directory named by `projectMomentum.purposeReview.dir` (unset by default).

## 7. Multi-machine posture

Unified. Suggestions, verdicts and the assessment marker are replicated momentum records. The assessment runs on the lease holder, and the marker keeps it to one a day across a lease move. The register reads the replicated Chief of Staff journal.

- machine-local-justification: physical-credential-locality. The purpose review folder is read on the machine whose config names it (Echo's agent home on the Studio). Its results only reach other machines as cited evidence inside replicated suggestions.

## 8. Rollback cost

Dark by default. Reverting the code removes the route, the service and the reader. Cards already opened stay on the Work Board as ordinary cards the owner can close.

## Second-pass review

Reviewer: an independent reviewer subagent with no author context, 2026-11-28 21:30 PT, reviewing the uncommitted S8 tree.

First verdict: Concern raised (three critical, four major, six minor). It confirmed findings 1 and 2 against the real Work Board service. Fixes:
1. The card was refused (a covers prefix that isn't allowed, and an id that isn't `wc_`). Fixed: a `wc_` id hashed from the date, and no covers key.
2. The question had the wrong shape. Fixed: `{ text }`, in both the open and the re-ask.
3. The model call shared the judge's component budget and was refused almost daily, marking the day lost. Fixed: its own `momentum-priority` component, registered in every LLM registry; a temporary refusal retries up to four tries a day.
4. Suggestions were saved but the card failed, and the day got marked. Fixed: the next pass finishes the card from the saved suggestions without a second model call. Answers follow the recorded order. The marker is written only once the card is open with its question.
5. A card created without its question counted as success. Fixed: the card is read back, and the question is asked if none is open.
6. A refused suggestion could return daily, because "newer" meant a file's change time. Fixed: an evidence fingerprint per suggestion; it returns only when the evidence differs.
7. The assessment could run on a half-written review. Fixed: it waits until the folder has been quiet for 45 minutes.
8. Approve overrode an answer, and a closed card could be re-asked. Fixed: an answer wins over a tap, and closed, archived or removed cards are never re-asked.
9. The lease wasn't checked after the model call. Fixed.
10. The register didn't follow PR 3678's fold. Fixed: latest per key first, then validation of the key and the value.
11. Review mapping. Fixed: the origin quote's topic is used, and two results claiming one project are both dropped.
12. Evidence re-read the union for every project. Fixed: the tick's entries are passed in.
13. Smaller mismatches. Fixed: the route reads live config; the fallback hour applies only with no review configured; the validator checks the conversation key, the order and the concern key; the misplaced comment is moved; the timer comment and this document are corrected.

The test gap behind 1 to 5 is closed by tests/unit/momentumPriorityCard.test.ts. It runs the card calls against the real WorkBoardService and the component budget against a real LlmQueue.

Second verdict (21:39 PT): Concern raised (two major, three minor). Fixes:
1. A refused change could still return daily: the fingerprint hashed the review line naming its dated file, and Momentum's counts. Fixed: the review concern is stated without the file (kept separately as `reviewSource`), and Momentum's evidence is categories, not counts.
2. The key checks rejected Slack, iMessage, WhatsApp and longer app keys. Fixed: `isValidConversationKey` from the Chief of Staff store, in the register and the validator.
3. A cleared priority without a record type could lose to an older value. Fixed: latest per `priority:` key first, then the type is checked on the winner.
4. A review run past midnight was never due. Fixed: today's or yesterday's folder counts.
5. Two machines writing a day's suggestions during a delayed stream: accepted as the union's documented limit and stated in As built.

Third verdict (21:43 PT): Concern raised (one new major, one minor). Fixes:
1. An unanswered suggestion was proposed again every day on a new card. Fixed: a change still waiting on an earlier open card is not proposed again. Test added.
2. Accepting yesterday's folder sent the card just after midnight from the same review. Fixed: the assessment marker records its review folder, and each folder feeds one assessment. Test added.


Fourth verdict (21:46 PT): Concur. Its one minor, non-blocking note is fixed anyway: a card finished from saved suggestions after a restart now marks the review folder those suggestions came from (each suggestion records its `reviewFolder`), so a folder never feeds a second assessment. Test added.
