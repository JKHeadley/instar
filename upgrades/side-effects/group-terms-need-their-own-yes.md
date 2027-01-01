# Side-Effects Review — Group: the terms of a service need their own yes, and a lasting written one counts

**Version / slug:** `group-terms-need-their-own-yes`

**Change class:** correction — corrects: observed: On 30 December 2026 the setup text for email told the agent that a yes to email had also accepted the terms of the sending service, although no page named them. It was read in the text, not seen to happen.; On 30 December 2026 the rule that every service setup shares counted only a yes given in the same conversation, so a person who had allowed it in writing before was asked again at each service. — surface: what the agent says and asks while it sets up email and what the agent asks about terms of service while it sets up a service

1. **Harm, one per member:** (1) The setup text said that the terms of the sending service were part of what the person had agreed to. The page names no terms, so an agent that followed the text would have accepted a contract for a person who had never been shown it. (2) The agent could accept terms of service only after a yes in the same conversation. A person who had once written that the agent may accept ordinary terms got the same question at every service, and the work stood still until they answered.
2. **Smallest change:** (1) The choice between the three ways of sending email now carries the terms of the one way that has them: a link, what stands out, and the sentence that choosing it accepts them. LIVE: after the installation a throwaway agent and an invented person are taken up to the question about the terms, without a signup. (2) One rule in the shared list: the own written instruction of the person counts within what it says, and the agent tells them afterwards what it accepted. LIVE: after the installation a throwaway agent and an invented person go through it once with and once without a written yes, without a signup.
3. **Left out:** (1) The page where a person says yes to email, the two other ways of sending, the limit on signup mails and the general rule about terms stay as they are. (2) Whoever has given no such instruction is asked as before. A charge, a separate contract and new permissions are always asked about, and the word of another agent does not count.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A yes to email is no yes to the terms of the sending service | group-terms-need-their-own-yes.md | upgrades/side-effects/terms-need-their-own-yes.eli16.md |
| A written lasting yes to ordinary terms counts | group-terms-need-their-own-yes.md | upgrades/side-effects/terms-need-their-own-yes.eli16.md |

`src/recommended/recipes.ts`: S2548 rewrites the choice and the step before the signup in the email setup; S2550 rewrites the shared rule on terms and shortens that step so that it points to the rule. `docs/specs/backup-email-sending.md`: each says in the same sentence what its own change does. `docs/specs/backup-email-sending.eli16.md`: the same in plain words. `tests/unit/email-recipe.test.ts`: S2548 adds one case, and S2550 changes one line of it. S2550 was sealed on the head of S2548, and the joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both say when the agent may accept terms of service for a person, and the second stands on the first in the same text, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** Only together do they ask as often as they should: the first asks for the terms of the sending service, and the second lets a lasting written yes answer that.
- **Which setting removes it?** For the terms no setting is added. For the lasting yes no setting is added.

## Side-effects questions

1. **Over-block:** A person who chose the sending service before they saw its terms is asked once more. A person whose instruction is unclear, or was given for another service only, is asked as before.
2. **Under-block:** The text tells the agent what to do; no program checks that it did. The agent judges the instruction itself. The report afterwards shows the person what was accepted, so that they can take the instruction back.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The agent may do less than before without asking. The agent may accept ordinary terms only within the own written words of the person, which they can take back. See docs/signal-vs-authority.md.
5. **Interactions:** Only together do they ask as often as they should: the first asks for the terms of the sending service, and the second lets a lasting written yes answer that. The general rule about the terms of a service counts here too; what it accepts as a yes is the second change of this group. It stands on the change of the email setup, whose step before the signup now points to this rule.
6. **External surfaces:** The words of the agent in the chat while it sets up email; The rule on terms in the setup text of every service, which the agent follows in the chat.
7. **Multi-machine posture:** The text is given out by the computer that does the setup, and nothing is stored. The text is given out by the computer that does the setup, and nothing is stored.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the old sentence is back; nothing was stored. After a revert every setup asks again; nothing was stored.

## Framework generality

The setup text is the same for every engine that runs the session. The rule is the same text for every engine that runs the session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the one planned case of 22 fails. With it all 20702 cases of the 174 named files pass; 5 more are switched off in main itself.
- Without the change exactly the three planned cases of 26 fail. With it all 20724 cases of the 174 named files pass; 4 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for the terms. No page changes for the lasting yes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The setup waits for the answer of the person when they have not seen the terms; nothing repeats by itself. The agent reads the instruction once for each setup; nothing repeats by itself.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A yes to email is no yes to the terms of the sending service: 2026-11-05 #2807 "setup asks before accepting a provider's terms".
  - A written lasting yes to ordinary terms counts: 2026-11-05 #2807 "setup asks before accepting a provider's terms".
- **Differs:** The general rule already asked before the terms of a service are accepted; the text for email was the one exception. The general rule already asked before terms are accepted; it knew no lasting word of the person.

## Constitution check

Checked for each change by 31 December 2026 (one check for the terms; one check for the lasting yes), every run completed; every point is answered in the member's record: One completed check for the terms with four points, all answered in the record, One completed check for the lasting yes with five points: three corrected the record, two answered.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A yes to email is no yes to the terms of the sending service

- **Harm:** the setup text for email told the agent that the terms of the sending service were part of what the person had said yes to on the page. The page names no terms. So an agent that followed the text would have accepted a contract in the name of a person who had never been shown it. This was read in the text, it was not seen to happen to anybody. The general rule for every other service says the opposite: a yes to the service is not a yes to the terms.
- **Smallest change:** the choice between the three ways of sending email now carries the terms of the one way that has them: a link, what stands out, and the sentence that choosing this way accepts them. Whoever chose without seeing that is asked before the account is opened. No new page, no new setting, no second question for anybody who saw the terms.
- **Left out on purpose:** the page where a person says yes to email, the two other ways of sending, the limit on signup mails, the storing of the key and the general rule about terms stay as they are.

### Summary of the change

src/recommended/recipes.ts puts the terms to the choice of the sending service and removes the sentence that took them as accepted. The two design pages of email sending say the same.

### Decision-point inventory

One: whether the person has accepted the terms. The person decides it. The agent shows the terms and waits.

### 1. Over-block

One more question for a person who chose without seeing the terms. The two other ways are not touched.

### 2. Under-block

An agent that does not follow its instructions could still send the form. That was so before as well.

### 3. Level-of-abstraction fit

Simplest sound route: the setup text of this one service, because only it had an exception from the general rule.

### Framework generality

The setup text is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new authority. The agent may do less than before without asking. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The general rule about terms counts for this service too and is not changed here. The limit on signup mails is still asked right before the form is sent.

### 6. External surfaces

The setup text for email, which the agent reads and puts into its own words in the chat. No page and no notice changes.

### 7. Multi-machine posture

The text is given out by the machine that does the setup. Nothing is stored and nothing is copied between machines.

### 8. Rollback cost

Revert the commit. Nothing was stored.

### Conclusion

The terms of the sending service are shown and accepted by themselves, and a yes to email no longer stands in for them. The text of the setup is longer by 587 characters. It is read once, when somebody sets up email. No program runs longer.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question, together with the choice of the way. Nothing repeats.

### Evidence pointers

tests/unit/email-recipe.test.ts. The text of the setup is longer by 587 characters. It is read once, when somebody sets up email. No program runs longer.

### Seen before

- **Searched:** the setup texts of all services, the page of a service, the design of email sending, earlier changes about terms, and open pull requests.
- **Found:** a change of 18 November 2026 brought the general rule that a session asks before it accepts the terms of a provider. The text for email was the one exception.
- **Reused:** that general rule and the choice the agent already offers.
- **Not a repeat:** the planned case fails without the change.
- **Honest limit:** the agent reads this text and follows it; no program stops a signup that was made without asking.

### Constitution check

One completed run on 31 December 2026 at 12:35 Pacific, 113 standards, four possible points.

- **Does a text alone hold back a signup (Structure beats Willpower), and is the consent stored before the form is sent (an irreversible act follows its durable cause)?** No, and that was so before. The form stands on the page of another company, and no program of this one sees the click. A field in which the agent states that the person agreed would only repeat what the agent says about itself. What this change takes away is worse: a sentence that told the agent the consent was there already. The answer of the person stands in the conversation, as for every other service.
- **Was the question tried in a real chat (Live-User-Channel Proof Before Done)?** Not yet, and the record says so. After the installation a throwaway agent is taken through the choice of the way up to the question about the terms, with an invented person and without a signup. Only then it is called finished.
- **Did a reader pass their own words (Iterative Audit to Convergence)?** Yes. Identity and Security wrote the sentences about the consent and passed them. So another builder, who wrote none of the text, reads both finished heads before the seal.

### Second-pass review

**Reviewer:** Claude Builder One, on 31 December 2026. It wrote none of the text, the case or this record, and read the finished text as it reaches the agent. Before that, Identity and Security had written the sentences about the consent and passed the wording on 30 December 2026.

**Verdict:** PASS

1. Can an agent that follows the text accept terms for a person who has neither seen them nor allowed it? No. The old short cut, the yes on the page, is gone from the setup text and from the design.
2. Is anybody asked twice? No. The choice of the sending service, made after the link and what stands out, counts as the yes. The step before the signup asks only when these were not shown.
3. Does the text say anything that the program does not do? No. The record says itself that no program stops a signup.
4. The ruling behind it, by Project Alignment on 30 December 2026: the terms are one question together with the choice of the way, and the two other ways name no terms.

Tier 1. Runtime file: src/recommended/recipes.ts, docs/specs/backup-email-sending.md, docs/specs/backup-email-sending.eli16.md. Test file: tests/unit/email-recipe.test.ts.

- **Harm removed.** The setup text for email told the agent that the terms of the sending service were part of what the person had said yes to on the page. The page names no terms. So an agent that followed the text would have accepted a contract in the name of a person who had never been shown it. This was read in the text, it was not seen to happen to anybody. The general rule for every other service says the opposite: a yes to the service is not a yes to the terms.
- **Smallest change.** The choice between the three ways of sending email now carries the terms of the one way that has them: a link, what stands out, and the sentence that choosing this way accepts them. Whoever chose without seeing that is asked before the account is opened. No new page, no new setting, no second question for anybody who saw the terms.
- **Left out on purpose.** The page where a person says yes to email, the two other ways of sending, the limit on signup mails, the storing of the key and the general rule about terms stay as they are.
- **Over-block and under-block.** Over-block: a person who chose the sending service before they saw its terms is asked once more. Under-block: the text tells the agent what to do; no program checks that it did.
- **Failure.** If the terms cannot be shown, no account is opened. The person can choose one of the two other ways.
- **Does the server wait?** The setup waits for the answer of the person when they have not seen the terms. Nothing else waits.
- **Layer and authority.** No new authority. The agent may do less than before without asking. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The text is given out by the machine that does the setup. Nothing is stored and nothing is copied between machines.
- **External surfaces.** The setup text for email, which the agent reads and puts into its own words in the chat. No page and no notice changes.
- **Rollback.** Revert the commit. Nothing was stored.
- LIVE: on with the installation.

### Seen before

- **Searched:** the setup texts of all services, the page of a service, the design of email sending, earlier changes about terms, and open pull requests.
- **Found:** a change of 18 November 2026 brought the general rule that a session asks before it accepts the terms of a provider. The text for email was the one exception.
- **Reused:** that general rule and the choice the agent already offers.
- **Not a repeat:** the planned case fails without the change.
- **Honest limit:** the agent reads this text and follows it; no program stops a signup that was made without asking.

### Constitution check

One completed run on 31 December 2026 at 12:35 Pacific, 113 standards, four possible points.

- **Does a text alone hold back a signup (Structure beats Willpower), and is the consent stored before the form is sent (an irreversible act follows its durable cause)?** No, and that was so before. The form stands on the page of another company, and no program of this one sees the click. A field in which the agent states that the person agreed would only repeat what the agent says about itself. What this change takes away is worse: a sentence that told the agent the consent was there already. The answer of the person stands in the conversation, as for every other service.
- **Was the question tried in a real chat (Live-User-Channel Proof Before Done)?** Not yet, and the record says so. After the installation a throwaway agent is taken through the choice of the way up to the question about the terms, with an invented person and without a signup. Only then it is called finished.
- **Did a reader pass their own words (Iterative Audit to Convergence)?** Yes. Identity and Security wrote the sentences about the consent and passed them. So another builder, who wrote none of the text, reads both finished heads before the seal.

### Framework generality

The setup text is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: A written lasting yes to ordinary terms counts

- **Harm:** the rule that every service setup shares let the agent accept terms of service only after a yes in the same conversation. A person who had once written that the agent may accept ordinary terms was asked the same question again at every service, and the work stood still until they answered.
- **Smallest change:** one rule in the shared list. The own written instruction of the person counts within what it says. The agent tells them afterwards what it accepted, with the link and what stood out.
- **Left out on purpose:** whoever has given no such instruction is asked as before. A charge, a separate contract and new permissions are always asked about. The word of another agent does not count. The examples of what stands out, the way to say not now and the cookie banner stay as they were.

### Summary of the change

src/recommended/recipes.ts lets the shared rule on terms count the own written instruction of the person and asks in every other case. The design page of email sending and two plain guides say the same.

### Decision-point inventory

One: whether the person has allowed it. The agent looks for their own written words and what they cover. In doubt the person decides.

### 1. Over-block

A person whose instruction is unclear, or was given for another service only, is asked as before. A general instruction covers every service.

### 2. Under-block

The agent judges the instruction itself. The limits hold in every case, and the report afterwards shows the person what was accepted, so that they can take the instruction back.

### 3. Level-of-abstraction fit

Simplest sound route: the list of rules that every service setup shares, so that no service can have a rule of its own.

### Framework generality

The setup text is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

The agent may accept ordinary terms without a new question, only where the person has allowed exactly that in writing. Nothing else is added. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The agent judges two things from the person's own words: what the instruction covers, and whether it still applies. It reads later messages for limits or a withdrawal. In doubt it asks. No word list decides this, and no extra model call is added, because the agent that does the setup reads the conversation anyway.

### 5. Interactions

The change before this one took away the exception of the email setup. Its step before the signup now points to this rule.

### 6. External surfaces

The rule on terms in the setup text of every service, which the agent follows in the chat. No page and no notice changes.

### 7. Multi-machine posture

The text is given out by the machine that does the setup. Nothing is stored and nothing is copied between machines.

### 8. Rollback cost

Revert the commit. Nothing was stored.

### Conclusion

A written lasting yes to ordinary terms counts within what it says, everything else is asked as before, and the person always hears what was accepted. The finished rule was given to a real model on 30 December 2026 with an invented person and an invented service, three times for each of eight situations. All 24 answers were right. It asked when there was no instruction, when it was taken back, when it covered only another service, when it was somebody else who gave it and when there was a price. It accepted when the instruction was valid, and it told the person afterwards, also when the setup failed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A valid instruction ends the question about ordinary terms. A charge or another contract that turns up later is asked about by itself. There is no fixed number.

### Evidence pointers

tests/unit/recommended-services-agreement-rule.test.ts, tests/unit/email-recipe.test.ts. The finished rule was given to a real model on 30 December 2026 with an invented person and an invented service, three times for each of eight situations. All 24 answers were right. It asked when there was no instruction, when it was taken back, when it covered only another service, when it was somebody else who gave it and when there was a price. It accepted when the instruction was valid, and it told the person afterwards, also when the setup failed.

### Seen before

- **Searched:** the shared rule, the setup texts of all services, the design pages and plain guides that speak of terms, earlier changes and open pull requests.
- **Found:** the shared rule reaches every service, so one place is enough. One older plain guide promised everybody a question; it now names the exception.
- **Reused:** the shared list of rules and its case that checks every service.
- **Not a repeat:** the planned cases fail without the change.
- **Honest limit:** the agent itself has to find and judge the written instruction. No program checks that it did.

### Constitution check

One completed run on 31 December 2026 at 12:39 Pacific, 113 standards, five possible points. Three of them corrected this record. The text for the agent stays as it was read.

- **Must the instruction name the service (Every Authorization Is a Candidate Standing Grant)?** No. The rule says that a general one covers all services. This record said it wrongly and is corrected.
- **Is a charge always asked about, even when it is allowed (Sign-off is kept for a short, fixed list)?** The rule says what an instruction about terms covers: terms, and not a payment. It does not end a permission to spend that a person has given by itself. The existing rule on money in the same list decides about that, and it is not changed here.
- **Does a program check that the instruction exists (Structure beats Willpower)?** No. The form stands on the page of another company, and no program of this one sees the click. That was so before. A field in which the agent confirms the instruction would only repeat what the agent says about itself. What helps the person is the report afterwards, with the link, so that they can take the instruction back.
- **Is there a judgment (Intelligence Infers, Keywords Only Guard)?** Yes, and the record now says it: the agent reads what the instruction covers and whether it still applies. No list of words decides that. In a trial with a real model all 24 answers were right.
- **Is there a limit of one question (Judgment Within Floors)?** No. The record sounded like one and is corrected. A charge that turns up later is asked about by itself.

### Second-pass review

**Reviewer:** Claude Builder One, on 31 December 2026. It wrote none of the text, the cases or this record. Before that, Identity and Security had written most of the rule and passed the wording on 30 December 2026.

**Verdict:** PASS, after one sentence.

1. It read the finished text as it reaches the agent, the design pages, the cases and every other place that speaks of the terms of a provider.
2. It found one older plain guide that still promised everybody a question. The guide now names the exception for a person with a lasting yes. With this sentence no second reading was needed.
3. Can an agent that follows the text accept terms for a person who has neither seen them nor allowed it? No. An instruction that is missing, unclear or taken back leads to the question.
4. Is anybody asked twice? No. A person with a lasting yes who still has to choose a way of sending email sees the link with the choice. That is information and no second question.

Tier 1. Runtime file: src/recommended/recipes.ts, docs/specs/backup-email-sending.md, docs/specs/backup-email-sending.eli16.md, docs/specs/recommended-services-agreement-stop.eli16.md. Test file: tests/unit/recommended-services-agreement-rule.test.ts, tests/unit/email-recipe.test.ts.

- **Harm removed.** The rule that every service setup shares let the agent accept terms of service only after a yes in the same conversation. A person who had once written that the agent may accept ordinary terms was asked the same question again at every service, and the work stood still until they answered.
- **Smallest change.** One rule in the shared list. The own written instruction of the person counts within what it says. The agent tells them afterwards what it accepted, with the link and what stood out.
- **Left out on purpose.** Whoever has given no such instruction is asked as before. A charge, a separate contract and new permissions are always asked about. The word of another agent does not count. The examples of what stands out, the way to say not now and the cookie banner stay as they were.
- **Over-block and under-block.** Over-block: an instruction that is unclear counts as missing, so the person is asked once more. Under-block: an agent could read an instruction more widely than it was meant.
- **Failure.** If the agent cannot find or verify the instruction, it asks. If the setup fails after the terms were accepted, the person is still told.
- **Does the server wait?** The setup waits only when there is no valid instruction. Before, it always waited.
- **Layer and authority.** The agent may accept ordinary terms without a new question, only where the person has allowed exactly that in writing. Nothing else is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The text is given out by the machine that does the setup. Nothing is stored and nothing is copied between machines.
- **External surfaces.** The rule on terms in the setup text of every service, which the agent follows in the chat. No page and no notice changes.
- **Rollback.** Revert the commit. Nothing was stored.
- LIVE: on with the installation.

### Seen before

- **Searched:** the shared rule, the setup texts of all services, the design pages and plain guides that speak of terms, earlier changes and open pull requests.
- **Found:** the shared rule reaches every service, so one place is enough. One older plain guide promised everybody a question; it now names the exception.
- **Reused:** the shared list of rules and its case that checks every service.
- **Not a repeat:** the planned cases fail without the change.
- **Honest limit:** the agent itself has to find and judge the written instruction. No program checks that it did.

### Constitution check

One completed run on 31 December 2026 at 12:39 Pacific, 113 standards, five possible points. Three of them corrected this record. The text for the agent stays as it was read.

- **Must the instruction name the service (Every Authorization Is a Candidate Standing Grant)?** No. The rule says that a general one covers all services. This record said it wrongly and is corrected.
- **Is a charge always asked about, even when it is allowed (Sign-off is kept for a short, fixed list)?** The rule says what an instruction about terms covers: terms, and not a payment. It does not end a permission to spend that a person has given by itself. The existing rule on money in the same list decides about that, and it is not changed here.
- **Does a program check that the instruction exists (Structure beats Willpower)?** No. The form stands on the page of another company, and no program of this one sees the click. That was so before. A field in which the agent confirms the instruction would only repeat what the agent says about itself. What helps the person is the report afterwards, with the link, so that they can take the instruction back.
- **Is there a judgment (Intelligence Infers, Keywords Only Guard)?** Yes, and the record now says it: the agent reads what the instruction covers and whether it still applies. No list of words decides that. In a trial with a real model all 24 answers were right.
- **Is there a limit of one question (Judgment Within Floors)?** No. The record sounded like one and is corrected. A charge that turns up later is asked about by itself.

### Framework generality

The setup text is the same for claude-code, codex-cli, gemini-cli and pi-cli.
