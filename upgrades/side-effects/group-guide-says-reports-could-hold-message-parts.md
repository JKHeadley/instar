- **Harm:** an owner who asks what was in the old fault reports gets an incomplete answer. The guide tells the agent where they went and that this has stopped. It does not say that some of them could contain parts of messages.
- **Smallest change:** one sentence in the paragraph that an agent uses when its owner asks, and one more pair in the update step for guides that already have the paragraph.
- **Left out on purpose:** no message is sent to anybody. Nothing about sending or keeping reports changes. A paragraph that somebody edited stays as it is.

# Side-Effects Review — Group: the guide tells what old fault reports could contain

**Version / slug:** `group-guide-says-reports-could-hold-message-parts`

**Change class:** correction — corrects: observed: the guide lets an agent say where the old fault reports went, but not that some could contain parts of messages, seen on 27 December — surface: the instructions of every agent and the feedback skill.

## Summary of the change

The guide paragraph about old fault reports gets the sentence "Some of them could contain parts of messages." in both places that write a guide. The update step gets one pair more, from the present paragraph to the new one, and its older pair ends in the new text too. Tier 1.

## Composition

The single member is upgrades/side-effects/guide-says-reports-could-hold-message-parts.md, with its plain record upgrades/side-effects/guide-says-reports-could-hold-message-parts.eli16.md and its release fragment upgrades/next/guide-says-reports-could-hold-message-parts.md.

## Decision-point inventory

None. The change adds a fact to a text. It starts no work, blocks nothing and gives no permission.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

A guide whose paragraph was edited does not get the sentence. That is meant: the words of the owner or the agent stay.

## 3. Level-of-abstraction fit

Simplest sound route: the one list that already holds the exact old and new lines of this guide.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. All read the same guide text.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The update step runs in the same place as before. A second run finds nothing to change. An update of the same paragraph by another change would need its own look at the final text.

## 6. External surfaces

The instructions of the agent and the text of its feedback skill. No screen, no route, no message.

## 7. Multi-machine posture

Each machine updates the guide of its own agent home when it installs the version. The step can run on every machine and gives the same text.

## 8. Rollback cost

Revert the commit. Guides that already got the sentence keep it; it stays true.

## Conclusion

The guide now holds the whole answer for an owner who asks. Whether an agent uses it is shown by the installed guide and a real question, not by this test. The paragraph in an installed guide was compared with the old line of the new pair: they are equal, letter for letter.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

## Evidence pointers

tests/unit/reports-guides.test.ts. The paragraph in an installed guide was compared with the old line of the new pair: they are equal, letter for letter.

## Seen before

- **Searched:** every place that writes this paragraph, the update step for guides, its tests, and open changes on the same lines.
- **Found:** the paragraph stands in two places that write a guide and in the list of the update step.
- **Differs:** the update step replaces whole known lines only. Without a new pair, an agent that already has the paragraph would never get the sentence.

## Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points.

- **A ban on grouping with another change of the same paragraph.** Right: the record gave no reason for a blanket ban. The sentence is gone. If another change touches the same paragraph, its final text is looked at.
- **The test shows the guide, not the answer of an agent.** Right: the conclusion said too much and is corrected. The change makes sure that the guide holds the sentence. After the installation one installed guide is read. An edited paragraph stays without the sentence, and the record says so.
- **Simplest route.** One sentence in the text and one more pair in the list that already exists for this purpose. No new step, setting or stored state. Leaving the pair out would be smaller, but agents that already have the paragraph would never get the sentence.

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** PASS on the code

- Tried with the new function on a really installed guide: the paragraph is found, gets the sentence once, and a second pass changes nothing.
- A paragraph that somebody edited stays as it is.
- An agent that still has the oldest line gets the new text in one step, because the older pair ends in it too.
- A new agent gets the sentence from both places that write a guide.
