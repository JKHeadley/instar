<!-- bump: patch -->
## What Changed
The Instar Design Standard has a new rule, `DS-DATA-12`: a summary made for a person leads with visuals, and its detailed text waits for a tap. The first view is built from marks that carry the state (bars toward a goal, sparklines, gauges, arrows, one large number per item) with labels of two or three words. Explanations, methods, caveats and sources are collapsed by default and open only when the person taps the item they belong to. The rule covers every page, dashboard, app or card summary an agent makes for a person.

The test is three seconds: a person looking at the first view, reading no sentence, can say what is good, what is stuck and what is getting worse. Before sending, someone who did not make the summary answers those questions from a phone-size screenshot alone, and their answers must match the data.

The older rule `DS-DATA-10` (one headline sentence, at most 5 figures, at most 150 words) is unchanged. The new rule says its 150 words are a ceiling, not a target.

Every agent's always-loaded instructions gain one line under "Feature Proactivity" that states the rule. Existing agents get it on update: the instructions are rebuilt from the template on every update.

## Why
On 10 December 2026 the owner was given a summary described as "at a glance" that he called a wall of text. His words: "Detailed text should always be something that the user reveals intentionally. What leads should be an intelligent and functionally aesthetic use of visuals. This should be an Instar standard".

## What to Tell Your User
Summaries I make for you now lead with pictures of the state: bars, arrows and one big number per item. The explanation for any item is one tap away, not in your way.

## Summary of New Capabilities
No new capability. One new design rule, checked by a person, and one new line of agent guidance.

## Evidence
None run by the author: no test, build or size check was run for this change. The rule is a review check, so no machine enforces it. `tests/unit/design-standard-parser.test.ts` now expects 70 rules (29 machine checks, unchanged), and `docs/design/rule-ids.lock.json` issues `DS-DATA-12`. The owner's words and the diagnosis are recorded in `docs/design-feedback/DF-0016-at-a-glance-wall-of-text.md`. The new instruction line is 308 characters, under the 400-character row cap in `tests/unit/claude-md-core-headroom.test.ts`; the free space left in the always-loaded instructions was not measured.
