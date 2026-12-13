# DF-0016 · "At a glance" was a wall of text

| | |
|---|---|
| Entry | DF-0016 |
| Date of feedback | 2026-12-10, 09:46 PST |
| Source message | Justin's Telegram message in the Chief of Staff conversation, relayed word for word to the session that built the page (its message and topic numbers are kept in the agent's private records) |
| Card | None; the page was rebuilt the same hour |
| From | Justin, in the Chief of Staff conversation |
| Screen | A public progress web page made by an agent for the owner |
| Surfaces | The web page, on a phone and on a desktop browser |
| Screenshot | Kept in the agent's private store, not in this public repository. It shows a column of cards, one per goal, each carrying a reading, a finish line and a projection as full sentences |
| Standard | `docs/DESIGN-STANDARD.md` |

## The owner's words

> we really need to work on the definition of "at a glance". This is NOT that. This is a wall of text. Detailed text should always be something that the user reveals intentionally. What leads should be an intelligent and functionally aesthetic use of visuals. This should be an Instar standard

After the rebuild, 2026-12-10, 10:06 PST:

> much better!

## What happened

An agent was asked for an at-a-glance progress page. Its first view was a column of cards full of sentences. The author checked that the page "read cleanly", which tests the text, not whether the state can be seen without reading.

## What is good

The rebuilt first view: three ring gauges, then one row per goal with a short name, a sparkline, a bar toward the goal, one number and a direction mark. Every sentence moved behind a tap on its row.

## Diagnosis: problems found

1. **The first view had to be read to learn the state.** No rule caught it: DS-DATA-10 allows up to 150 words and its check runs on dashboard tabs only. DS-DATA-12 is added.
2. **Explanations, methods and caveats sat on the first view.** No rule said where detailed text belongs. DS-DATA-12 is added; DS-DATA-11 already requires that a tap opens something.
3. **The author judged the page by reading it.** No rule asked for a reader who did not make the page. DS-DATA-12's check is added: a non-author answers from a phone-size screenshot alone.

Why no check caught it: a page an agent builds for a person outside the dashboard passed through no design check at all.

## Rules this entry added or sharpened

| Rule | Added or sharpened | Problems |
|---|---|---|
| DS-DATA-12 | Added | 1, 2, 3 |

DS-DATA-12 · Visuals lead; detailed text waits for a tap.

## Concrete fix

Done for the page that drew the feedback, the same day. For every other agent-made summary: the author applies DS-DATA-12 before sending, from the release that carries it.

## Status

Diagnosed; the page is fixed and the owner's reply to the rebuilt view is quoted above. DS-DATA-12 is a review check. No machine check exists for it, because no machine check yet tells marks from sentences on an arbitrary page.
