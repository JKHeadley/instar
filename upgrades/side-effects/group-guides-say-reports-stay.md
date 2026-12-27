- **Harm:** An agent can write down a fault of Instar as a report. Since an earlier change such a report stays on the machine. The guides still say that it goes to the maintainers by itself, and the answer to a new report says that forwarding will be tried again later. So agents tell their owners something that is not true.
- **Smallest change:** The wrong sentences are replaced by one true statement, the same everywhere: the report stays on this machine and is not sent to the Instar maintainers. The receipt says the same.
- **Left out on purpose:** What is sent, and when, does not change. The route for trying again and its scheduled job stay as they are. If a later change lets an owner send a single report, these sentences have to change with it, to one that holds for both cases.

# Side-Effects Review — Group: the guides say that a report stays on this machine

**Version / slug:** `group-guides-say-reports-stay`

**Change class:** correction — corrects: observed: on 26 December 2026, read in the shipped texts, the guides for agents say that every report goes to the maintainers by itself, while the program keeps it on the machine. — surface: instructions for agents and the receipt of a report.

## Summary of the change

Agents say what is true about reports.

## Composition

The single member is upgrades/side-effects/guides-say-reports-stay.md, with its plain record upgrades/side-effects/guides-say-reports-stay.eli16.md and its release fragment upgrades/next/guides-say-reports-stay.md.

## Decision-point inventory

The text says only what is true today and promises nothing for later. The program decides whether a report may be sent, and the receipt asks the program instead of assuming it.

## 1. Over-block

None. Nothing is refused or held back by this change.

## 2. Under-block

A line that an owner has edited keeps its old statement. The heading of the section in the instructions keeps its name.

## 3. Level-of-abstraction fit

Simplest sound route: The texts are corrected where they are written for new agents, and in the update step for existing ones. The receipt has one function for this sentence, used by the answer and by the later look.

## Framework generality

The same texts go to every framework: the skill is corrected in the places of all three.

## 4. Signal and authority

No authority changes. Whether a report may be sent is decided where it was before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The update step compares whole lines, so it cannot touch a line another step has changed. A skill that carries a stamp of its own text keeps a matching stamp.

## 6. External surfaces

The setup guide's last question, the README and the list of skills say it in the same words. No new screen and no new message.

## 7. Multi-machine posture

Each machine corrects its own copy of the guides when it is updated. Nothing is passed on to another machine.

## 8. Rollback cost

Reverting brings the old texts back for new installations. Agents that were already updated keep the corrected lines, which stay true.

## Conclusion

The guides, the receipt and the program say the same. After an installation, the instructions of our own test agent must hold the new sentence and none of the old ones, and a new report must be answered with "Kept on this machine and not sent."

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A later change that lets an owner send a single report carries the change of these sentences with it.

## Evidence pointers

tests/unit/reports-guides.test.ts, tests/unit/feedback-receipt.test.ts, tests/unit/feedback-routes.test.ts, tests/unit/CorrectionLoopDriver.test.ts, tests/e2e/feedback-receipt-alive.test.ts. After an installation, the instructions of our own test agent must hold the new sentence and none of the old ones, and a new report must be answered with "Kept on this machine and not sent."

## Seen before

- **Searched:** all texts that an agent or an owner reads about reports: the instructions of a new agent, both feedback skills, the setup guide, the feature list, the README, the pages of the site, the receipt, and the question an owner gets when an agent proposes a report.
- **Found:** the same wrong statement in each of them, in different words.
- **Changed:** each place, and for existing agents the nine lines that an earlier version wrote into their own files.

## Constitution check

Two completed runs, 113 standards each: the second because one line was added to the guides after the first. One possible point in each, both answered here; the code stays.

- **Must a later builder remember to change these sentences?** Not from memory. The change that would let an owner send a report has a written order, and that order already names this file, today's lines as the old ones, and a sentence that holds for both cases. Until then nothing can become untrue by itself, because no part of the program can record a yes today.
- **Why does the list keep only the newest 1000 reports?** This change does not set that limit; it was there before. The guide says "the newest reports", so an agent does not promise more than the list holds.

## Second-pass review

**Reviewer:** Ladder Operations for the code; One Decision Card for the words. Neither wrote the code.

**Verdict:** PASS from both on 26 December 2026, by reading the whole difference. The proof is in the runs named in this record.

1. The claim itself was checked in the source: a report leaves the machine only with a recorded yes, and nothing in the program can write that record today. So "it is not sent" is true for every agent that was not changed by hand.
2. The receipt asks the real rule of the program and does not assume an answer. An agent changed by hand gets the true sentence as well.
3. The welcome text of the setup guide says that sharing happens only with permission. That does not contradict the new sentences and stays.
4. The first reading of the words found four points, all repaired: two sentences about trying again that contradicted each other, descriptions that began with "submit", one untrue line that existing agents would have kept, and an unclear entry about how long reports are kept.
5. For the next builder: on the day a way to give the yes is built, these sentences must change again, with today's new lines as the old ones.
6. Added after the first reading, as one line: what an agent answers when the owner asks about earlier reports. Checked in the source: the list keeps the newest 1000 reports and marks each one that was sent, and the sentence promises no more than that.
