# Interaction family review: "The Owner Needs Only a Phone and a Face or Fingerprint" (2026-12-12)

## Scope and authority

The change adds one proposed article to the Interaction family of `docs/STANDARDS-REGISTRY.md`, *The Owner Needs Only a Phone and a Face or Fingerprint*, as a child of *Mobile-Complete Operator Actions*. It adds one name-back line under that parent, one line in the list of amendments pending in the second book, and one relation in the generated hierarchy block (53 to 54 relations, 28 to 29 parents). The test that counts articles moves from 107 to 108 and asserts the title. No existing article's rule changes.

The article is marked proposed and pending operator ratification. The owner's directive is his own message of 2026-11-24; the two sentences quoted in Earned from are his. Rules (1) to (5) are the agent's wording of that directive and have not been put to him. The approval that ratifies the article and lets this merge is the owner's approving review on the pull request, on its exact final commit. Nothing here claims it has been given.

This change is made on top of the change that adds two Substrate articles; the counts above assume that one has landed.

## Review

- **Author:** a helper of the session that prepared the change, working from the owner's messages.
- **First independent reader:** read the draft against the parent, *The Person Decides; the Agent Does the Rest*, the registry's joining rules, and the owner's messages. Nine findings, all applied.
- **Second independent reader:** read the text after those fixes. No design finding. One required precision fix and two optional ones, all applied.
- **Family reviewer:** did not write the article; applied the readers' fixes, re-applied the text on the current base, and wrote this report.

## Findings against the family

1. **Rule (2) no longer forbids the flow the owner asked for.** The draft failed any move to a second surface; the owner's own request is a link in the chat that opens on the same phone. The rule now fails only a flow that sends the owner off the phone. Resolved.
2. **Rule (1) says what may be asked.** A face or fingerprint check is the most the flow may ask beyond taps. Resolved.
3. **Rule (5) does not claim what is not built.** The signed approval slip is stated as not built, in the Rule and in In practice, with the two open items that would build it. Resolved.
4. **The name-back line does not mark the ratified parent as pending.** The words "pending operator ratification" inside the parent's body made the hierarchy check treat the parent as pending. The line now says "not yet ratified by the operator"; the parent reads as ratified and the child as pending. Resolved.
5. **Rule (4) is honest about what a session can test.** A session acting as the owner at phone size cannot give the face or fingerprint check, and its report must say so. Resolved.
6. **No overlap left with the parent.** The parent says an operator action can be finished from a phone and opens its surfaces with a PIN. The child is narrower in who it covers and stricter in what it asks. Whether a typed PIN counts as needing something besides the phone is stated as a question the owner has not ruled on. Stated, not resolved here.
7. **Earned from separates the owner's words from the agent's reading.** The photo is described as the agent's reading; the two quoted sentences are the owner's. Resolved.
8. **No private conversation or message numbers are added.** The source is given as the owner's own conversation with the agent on a stated date. Resolved.
9. **The Interaction reference floor is unchanged at 8 of 13.** The article adds no code reference; it is documented-only, and its In practice and Applied through fields say the check that would enforce it is not built.
10. **The article names a tracked check instead of a review question alone.** After the built-in constitution check (below), Fails, In practice and Applied through tie an owner-facing flow to the completion gate of *Live-User-Channel Proof Before Done* (which blocks only in its blocking mode and only for a feature declared user-facing, and the article says so) and require an owner-finished row in its signed scenario record. The gate's requirement of that row is commitment CMT-4100, open and not built, and the article says so. Resolved in the text; the enforcement itself is owed.
11. **A step no session can exercise is unproven, not passed.** Rule (4) now says a session's run proves every step except the face or fingerprint check, and the flow is a pass only once that step has been exercised on a real phone, on a test device. Resolved.
12. **The source of the quoted words can be produced.** Earned from says each quoted message is in the agent's message log under its date and time and can be searched there by its words, and that the private message numbers are not printed in the article. A stated trade-off, not a pointer in the file.
13. **The 2.0 book is named.** The amendments list and Applied through say adoption into 2.0 is proposed with ratification here. Resolved.

No finding is left open that concerns the design of the article. Finding 6 is a question for the owner and is written into the article.

## Built-in constitution check

The check was first run after the article had been published for review, not before; that was an omission in the hand-over, found by the Chief of Staff. Two runs on the published text (2026-12-12, 11:51 PT) put six standards at risk between them. The text was then changed (findings 10 to 13) and the check run twice more (11:59 PT), after which a reader who wrote none of it read the difference and six sentences were tightened so that they do not overstate what the completion gate does today. Two runs at 12:09 PT raised, both times, that rule (4) let the owner's ordinary use be the first time the face or fingerprint step is exercised on a real phone. Rule (4) was changed to "on a test device", so that the owner is never the first to meet a broken step. That was the last change. The exact final text was then checked twice for the record (12:15 PT; both runs completed and judged all of it). What those two runs raise, with the answer:

- *Structure beats Willpower* (both runs): the completion gate starts in a mode that only logs and does not look for the owner-finished row, so a reader has to check it. True, and stated in the article; commitment CMT-4100 is the tracked answer.
- *Agent Proposes, Operator Approves* (one run of two): the approval slip of rule (5) lets the agent write the list the owner confirms, so the list shown and the work done could differ. The slip is not built; that is a requirement for its design (instar#3790), and the article claims nothing about how it is built.
- *Attributed Statements Trace to Their Source* (one run of two): the quoted words are given by date and time and can be searched in the private message log, without a pointer in the article. A stated trade-off (finding 12).
- *Verify the State, Not Its Symbol* (one run of two): the article leaves open whether a PIN prompt counts as needing something besides the phone and the face or fingerprint check. That is the question for the owner named in finding 6; only he can settle it.
- *Live-User-Channel Proof Before Done* (one run of two): rule (4) still lets a test pass when the owner himself finished the flow. That is the owner using his own product, not a test asked of him; a session acting as the owner is the route before anything is put to him.

Earlier runs on the changed text (11:59 and 12:09 PT) also raised, once each, that rule (5)'s single confirmation could exclude approvals needing their own step (rule (5) is the owner's own request; the slip design is where exceptions are decided), and that a missing or incomplete record is treated as a fail though it shows only that the outcome is unknown (the article fails toward "not passed" on purpose).

Standards raised on the published text and not raised in either run on the final text: *Observation Needs Structure*, *No Deferrals*, *One Constitution, Two Books Aligned*.

## Checks run on the final tree

Run by the reviewer on the uncommitted tree; no test suite or build was run: `generate-standards-hierarchy --check` clean (54 relations); `lint-registry-insertion-placement` clean (111 articles); `lint-registry-tree-parentage` clean (54 relations, all resolving both ways); `lint-documented-only-countdown` clean (6 and 39, soonest 22 March 2027); `lint-standard-code-backreference` and `lint-no-direct-standards-registry-path` clean; `standards-coverage --json` reads 111 articles, no false claim, no dangling reference, and only the Interaction record needed re-recording. The test count of 108 is reasoned from the two changes before it and has not been observed.

## Limits of this review

The readers read the article on an earlier base; the text was re-applied by content and is unchanged apart from their fixes and the changes of findings 10 to 13. A reader who wrote none of it reads the difference on the final tree before this goes to the test line. The review reads one article against its parent and family; it is not a new audit of every Interaction article. Whether the two open items named in rule (5) are still open was not reread.
