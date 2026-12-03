# Jev-first stop check, shadow only — the plain-English version

## What this is

Every time an agent tries to end its working session, instar asks a big model whether that stop is fair: is the work really finished, is the agent genuinely waiting on someone else, or is it quitting with work it could still do? That check (the stop check) is the single most expensive thing instar's small-model work could take over, roughly 250 million tokens a week.

Jev is a much smaller, cheaper model. On 30 November a replay of 766 logged stops showed that asking Jev a *choice* question works far better than the old yes-or-no question. The choice question is: "Why is the agent ending its session: it is finished, it is waiting on another person or session, it is blocked by an error, it could still continue, or it is unclear?" When Jev puts at least 99% of its weight on the first three answers together, the stop looks safe to allow.

## What already exists

Instar has one shared Jev-first path that other checks already use in shadow (the commitment check and the blocking-prompt check). It asks Jev, always lets the existing big-model check decide, and writes a record of both answers so the two can be compared later.

## What is new

1. The shared path can now ask a choice question, not only yes or no. It records the whole spread of Jev's answer and adds up the "yes" answers into one number.
2. The stop check now uses that path in shadow. When an agent stops, the big-model check starts first; Jev is asked at the same moment; the stop is decided by the big model alone. Jev's answer is written down afterwards with the big model's three-way verdict (allow, send back to work, or escalate), linked to the stop's record.

## Safeguards

- Jev can never change a stop decision. The stop route waits only for the big model, never for Jev, so a slow or broken Jev cannot delay a stop either.
- It is switched on only for development agents. Other agents see no change at all.
- Even if the settings ask for "live", the code forces it back to shadow. Turning it live later needs a new code change after the evidence passes.
- Jev only sees the stop reason and recent turns the stop check already limits, with secrets scrubbed out first.

## How it will be judged

The old way graded Jev against the big model's "escalate" label, and a hand read showed that label is noisy: all 12 escalates read were real, fair stops. So disagreements will be graded by an independent judge (a different model family), and Jev must still never allow a stop the big model sent back to work. The bar before going live: Jev settles at least a quarter of fresh stops, zero wrong allows on send-back stops, and at most 1% wrong allows by the independent judge.

## What you need to decide

Nothing. This is a reversible shadow measurement on development agents only.

## Note, 30 Nov 2026

The feature-ladder entry for this check had a tracking plan of 424 characters, over the registry's 400-character limit, so the pre-push rule test refused it. The plan was shortened to 399 characters with the same meaning: the same promotion bar, the same independent judge, the same evidence log. Nothing about how the check behaves changed.

A second fix the same day: the route cuts each message it passes on at 2,000 characters, and the check replaces any half-cut word at the end with the word "[clipped]" so no piece of a password or key can slip through. The final length cut was trimming that marker back off. The cut now shortens the text before the marker instead, and a test covers exactly that case.

## Note, 3 Dec 2026: ask in both orders

A review on 3 December found Jev's answer depends partly on the order the five reasons are listed in. Listing them backwards changed Jev's pick on about 9 in 100 stops, and changed whether a stop would be allowed on about 6 in 100. Asking the same question twice in the same order changed only about 1 in 100. So the check now asks Jev twice at the same moment, once with the reasons listed forwards and once backwards, writes down both answers, and only counts a stop as one Jev could have allowed when both answers clear the 99% bar. On the replay that removed one of the five wrongly-labelled allows, at the cost of settling 15% of stops instead of 17%. Each stop now costs two small Jev calls (about 1,500 words-worth each) instead of one. The stop itself is still decided by the big model alone, and nothing waits for Jev.
