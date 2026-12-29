- **Harm:** The agent could ask a question already covered by a standing decision when it found no similar earlier question.
- **Smallest change:** Check a private standing decision alongside earlier answers and show a verified match to the agent for review.
- **Left out on purpose:** A missing, unreadable or incomplete card gives no reminder. A late or unverifiable answer also lets the ordinary review proceed.

# Side-Effects Review — Group: check standing decisions before asking a question again

**Version / slug:** `group-private-standing-decision-reminders`

**Change class:** correction — corrects: observed: The agent could ask a question already covered by a standing decision when it found no similar earlier question. — surface: People who use a standing decision card in a private conversation with their agent.

## Summary of the change

Check a private standing decision alongside earlier answers and show a verified match to the agent for review.

## Composition

The single member is upgrades/side-effects/private-standing-decision-reminders.md, with its plain record upgrades/side-effects/private-standing-decision-reminders.eli16.md and its release fragment upgrades/next/private-standing-decision-reminders.md.

## Decision-point inventory

Only a conversation known to be private to the owner qualifies. A marked card can add one model call per eligible message. The log records the kind of reminder and the response without the quotation.

## 1. Over-block

A missing, unreadable or incomplete card gives no reminder. A late or unverifiable answer also lets the ordinary review proceed.

## 2. Under-block

Only a conversation known to be private to the owner qualifies. A marked card can add one model call per eligible message. The log records the kind of reminder and the response without the quotation.

## 3. Level-of-abstraction fit

Simplest sound route: With a question and no similar earlier question, delivery used to continue as soon as review ended. It can now wait up to five seconds after review. Both checks share that limit. Messages without questions skip the lookup.

## Framework generality

Check a private standing decision alongside earlier answers and show a verified match to the agent for review.

## 4. Signal and authority

The reminder gives no permission. The sender can explain what changed and still ask. An earlier answer takes priority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

One additional balanced model judgement can compare an eligible question with the marked card. The model assesses scope. Code checks the audience and the source passage before giving an advisory reminder.

## 5. Interactions

A reminder requires the quoted words under the cited reference. The sender can still raise a changed circumstance.

## 6. External surfaces

People who use a standing decision card in a private conversation with their agent.

## 7. Multi-machine posture

Each sending computer reads its own local card for this review. The check neither copies the card to other machines nor requests one from a peer. Different local cards can yield different reminders.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Check a private standing decision alongside earlier answers and show a verified match to the agent for review. For two weeks after installation, compare standing-word entries in the private log against the questions and record mistakes and late verdicts in a dated private review.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. For two weeks after installation, check the reminders privately for mistaken matches and record how often a verdict arrived in time.

## Evidence pointers

tests/e2e/answered-before-alive.test.ts, tests/integration/telegram-reply-answered-before.test.ts, tests/unit/answered-before.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/provenance-coverage-ratchet.test.ts. For two weeks after installation, compare standing-word entries in the private log against the questions and record mistakes and late verdicts in a dated private review.

## Seen before

- **Searched:** src/core/answeredBefore.ts, src/server/routes.ts and the routing, benchmark and provenance registries
- **Who calls it:** Outgoing message review.
- **Reused:** The earlier answer check, its wait limit and the private audience check.
- **Not used:** A second delivery gate could prevent a necessary question.

## Constitution check

On 28 December the reviewer checked the change against 113 standards and raised six findings. Each is addressed below.

- **Wait and cost.** The existing five seconds after review bound the delay to the sender. A late match is lost. Running the two checks together preserves that limit. One additional judgement per eligible question limits provider use. An uncertain result lets the question through instead of starting another call.
- **Conflicting evidence.** An earlier answer gets the single reminder slot. That can hide a newer standing decision. The reminder is advisory. The agent still has to establish which instruction applies and can explain a change.
- **Computers.** The sending computer reads its local card. Other computers may give different reminders. No file synchronization is added.
- **Judgement inventory.** The corrected inventory includes the additional balanced model call and the checks applied to its answer.
- **Follow-up.** The private log records standing-word on the reminder and response. The reviewer will record dated observations of mistaken hints and late answers for two weeks. The public release record contains no private examples.

## Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The reviewer checked the audience, time limit and matching of a quotation to its own reference. A private replay found that some repeated questions still went through. A missing or late answer leaves ordinary delivery in place.
