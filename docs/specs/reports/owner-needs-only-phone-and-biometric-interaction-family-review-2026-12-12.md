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
9. **The Interaction reference floor is unchanged at 8 of 13.** The article adds no code reference; it is documented-only and says so in its own Fails and Applied through fields.

No finding is left open that concerns the design of the article. Finding 6 is a question for the owner and is written into the article.

## Checks run on the final tree

Run by the reviewer on the uncommitted tree; no test suite or build was run: `generate-standards-hierarchy --check` clean (54 relations); `lint-registry-insertion-placement` clean (111 articles); `lint-registry-tree-parentage` clean (54 relations, all resolving both ways); `lint-documented-only-countdown` clean (6 and 39, soonest 22 March 2027); `lint-standard-code-backreference` and `lint-no-direct-standards-registry-path` clean; `standards-coverage --json` reads 111 articles, no false claim, no dangling reference, and only the Interaction record needed re-recording. The test count of 108 is reasoned from the two changes before it and has not been observed.

## Limits of this review

The readers read the article on an earlier base; the text was re-applied by content and is unchanged apart from their fixes. A reader who wrote none of it reads the difference on the final tree before this goes to the test line. The review reads one article against its parent and family; it is not a new audit of every Interaction article. Whether the two open items named in rule (5) are still open was not reread.
