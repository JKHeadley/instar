# Side-Effects Review — Group: the owner's words are kept, and approvals are not asked for twice

**Version / slug:** `group-owners-words-kept-and-approvals-not-asked-twice`

**Change class:** correction — corrects: observed: on 2026-12-24 none of 1,372 listed messages in 38 conversations was marked as the owner's, so all 30 packets handed to a shortened conversation said that no owner message had been listed; and on the same day two approvals already given were asked for again only because a model went from version 6.2 to 6.3 — surface: context layers, label and authority of stored messages, and the list of things that need the owner

1. **Harm, one per member:** (1) After its context is shortened, a conversation gets a packet that should hold the owner's last messages word for word. On 24 December 2026 all 30 packets on one machine said that there were none; of 1,372 listed messages in 38 conversations not one was marked as the owner's, so sessions worked from their own summary and asked again. (2) Two approvals for the feedback models stood on the owner's list again, although both were given and active; only the model's version had gone from 6.2 to 6.3.
2. **Smallest change:** a stored message counts as the owner's when the sender number named by Telegram is the number in the owner's own profile; a newer version of the same approved model counts as covered when approval and proposal are compared.
3. **Left out:** the rule that opens private memory, which is unchanged; pasted text without a line of dashes, which cannot be told apart; the backfill step, which is off by default; moving the feedback jobs to the newer model. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A stored message counts as the owner's when its sender number is the one in the owner's profile | group-owners-words-kept-and-approvals-not-asked-twice.md | upgrades/side-effects/owners-words-kept-and-approvals-not-asked-twice.eli16.md |
| A newer version of the same approved model counts as covered by the approval | group-owners-words-kept-and-approvals-not-asked-twice.md | upgrades/side-effects/owners-words-kept-and-approvals-not-asked-twice.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One marks stored messages, the other compares two version numbers in an approval.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none. Model names that do not have the form name, version, name still have to match exactly.
2. **Under-block:** a pasted part without a line of dashes is not recognised. A newer model version is not used, only no longer asked about: the jobs still call exactly the approved version.
3. **Level of abstraction:** the owner check for private memory refuses the bare number on purpose and stays as it is; the looser question belongs only to the marks. The version comparison sits beside the list of fields it belongs to.
4. **Signal vs authority:** the mark is a signal; an anchor and settled decisions still need the owner's own message. The person's approval stays the only authority; none is created, renewed or restored. See docs/signal-vs-authority.md.
5. **Interactions:** if the owner's profile gets another number, the messages are marked anew. The dashboard and the owner's list read the same proposal, so the two rows go away together.
6. **External surfaces:** the packet after a shortening now holds the owner's last messages. No message is sent and no route changes its form.
7. **Multi-machine posture:** each machine marks its own stored messages and does not send the marks; the approval stays bound to the machine that runs the feedback work.
8. **Rollback cost:** revert the commit, or one member's files. The messages are marked anew by the old rule, and the two rows come back. No state repair.

## Framework generality

The marks are framework-agnostic: they concern who wrote a stored message and have no branch on claude-code, codex-cli or gemini-cli. The version exception holds only for codex-cli, because only there a call is pinned to the approved version; every other framework still asks.

## Self-action

unbounded-self-action: no loop, timer or retry is added.

## Class-Closure Declaration

`instrument-semantic-darkness`: closure n/a. The packet reported the missing words truthfully, but the listing gave the same mark to an unknown sender and to an owner known only by number. Tests now hold an owner with a profile beside another person, a forward and an agent. The model member adds no loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #3479 brought the marking and the packet, #3562 the mark for recovered messages, #4552 changed memory privacy; none compares the number with the owner's profile.
- **Differs:** an owner with a profile was never tested, and the approvals were compared by the exact version.

## Constitution check

Checked once for each change on 24 December 2026, both runs completed. Stored messages: one possible finding, observability; the count per mark already has a route, and it is this count that showed zero for the owner. After that run one small part was added, the care with pasted text, and the check was not repeated. Model version: two possible findings, no change to the code; an older version still asks, and the sorting call requires exactly the approved model.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in. The owner question was also read by the session for identity and security levels.

## Member: The owner's own words are marked as the owner's

- **Harm:** after its context is shortened, a conversation gets a packet that should hold the owner's last messages word for word. On 24 December 2026 all 30 packets on one machine said that there were none, although the owner had written that morning. In 38 conversations 1,372 messages were listed and not one was marked as the owner's, so sessions worked from their own summary and asked again.
- **Smallest change:** a stored message counts as the owner's when the sender number named by Telegram is the number in the owner's own profile. Stored messages are marked anew by the existing listing, because its fingerprint now contains that number. A conversation that gets its anchor only then treats everything before that turn as history. A message with a line made only of dashes says that it may hold pasted text, settles no decision and confirms no goal; it can still withdraw one.
- **Left out on purpose:** the rule that opens private memory, which is unchanged; pasted text without such a line, which cannot be told apart; the backfill step, which is switched off by default and would keep an earlier start mark; any new setting.

### Summary of the change

One new question, "is this stored message the owner's?", asks the two existing checks and then compares the sender's number with the owner's own profile. The two places that mark stored messages use it. A conversation anchored late treats earlier messages as history. Tier 1, five runtime files, about twenty-five lines.

### Decision-point inventory

One existing decision is changed: whether a stored message carries the mark "operator". Whether a sender may see private memory is a different decision and is not changed.

### 1. Over-block

None.

### 2. Under-block

Forwarded messages, agents' messages and recovered messages are sorted out before the question is asked. Another person's number never matches. A pasted part is named when a line of dashes sets it off, otherwise it is not recognised. Older messages without a forwarding answer count as not forwarded.

### 3. Level-of-abstraction fit

Simplest sound route: the owner check for private memory refuses the bare number on purpose and stays as it is. The looser question belongs only to the marks. Writing the profile into every stored message would be the larger change and would not help the messages already stored.

### 4. Signal and authority

The mark is a signal. An anchor and settled decisions still need the owner's own message, as before. No old decision settles through the new mark, because settling needs a note written when the message arrived. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made: two numbers are compared. No model call is added.

### 5. Interactions

The practice run of the packet uses the same mark and changes with it. If the owner's profile gets another number, the messages are marked anew. The backfill step is off by default; switched on, it sets an anchor without a turn and keeps an earlier start mark, so old goals could still ask there. It is left out.

### 6. External surfaces

The packet after a shortening now holds the owner's last messages. No message is sent.

### 7. Multi-machine posture

Each machine marks its own stored messages and does not send the marks. The profile is the one every machine already has.

### 8. Rollback cost

Revert the commit. The messages are marked anew by the old rule. No state repair.

### Conclusion

A session has the owner's words again after its context was shortened.

### Class-Closure Declaration

`instrument-semantic-darkness`: closure n/a. The packet reported the missing words truthfully, but the listing gave the same mark to an unknown sender and to an owner known only by number. Tests now hold an owner with a profile beside another person, a forward and an agent.

### Evidence pointers

tests/unit/context-layer-user-corpus.test.ts and tests/unit/context-layer-anchor-ledger.test.ts

### Framework generality

The change is framework-agnostic: it concerns who wrote a stored message and has no branch on claude-code, codex-cli or gemini-cli.

### Seen before

- **Searched:** merged changes about the marking of stored messages, the standing packet and the owner check, and the action list.
- **Found:** #3479 brought the marking and the packet, #3562 the mark for recovered messages, and #4552 changed memory privacy. None of them compares the number with the owner's profile.
- **Differs:** the existing tests know an owner without a profile, where the number alone is enough. An owner with a profile was never tested.

### Constitution check

One run on this record, completed, one possible finding.

- **Observability (rule 39).** The counts already exist: `GET /topic/:id/user-corpus` gives the number of messages per mark, the owner's among them, and it is this count that showed zero for the owner in every conversation. After the change the same count shows whether the owner's messages are recognised. No second counter is added.

After the run one small part was added at the request of the project lead: a message with a line made only of dashes says that it may hold pasted text, settles no decision and confirms no goal. The check was not repeated.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change; the owner question was also read by Identity and Security Levels

**Verdict:** PASS on the code from both, on 24 December 2026. Operations read the final head after a last condition was added. Neither ran types or tests.

1. The four senders are decided as wanted. A forward and an agent's message are sorted out before the number is looked at, and a quoted message is stored beside the text, not in it.
2. The check for private memory is unchanged, so the new mark opens nothing.
3. It named two limits, both written into the record: old messages without an answer to "was it forwarded?", and the backfill step.
4. It asked for a trial on a copy of the store and a copy of the old marks before the installation. The trial is in the record.
5. The last condition was read on the final head: a message that may hold pasted text confirms nothing and can still withdraw.

Tier 1. Runtime files: src/users/MemoryPrivacy.ts, src/commands/server.ts, and in src/monitoring/contextLayers userCorpus.ts, standingPacket.ts and anchorLedger.ts. New cases: tests/unit/context-layer-user-corpus.test.ts and tests/unit/context-layer-anchor-ledger.test.ts and tests/unit/context-layer-standing-packet.test.ts.

- **Harm removed.** After its context is shortened, a conversation gets a packet that should hold the owner's last messages word for word. On 24 December 2026 all 30 packets on one machine said that there were none, although the owner had written that morning. In 38 conversations 1,372 messages were listed and not one was marked as the owner's, so sessions worked from their own summary and asked again.
- **Smallest change.** A stored message counts as the owner's when the sender number named by Telegram is the number in the owner's own profile. Stored messages are marked anew by the existing listing, because its fingerprint now contains that number. A conversation that gets its anchor only then treats everything before that turn as history. A message with a line made only of dashes says that it may hold pasted text, settles no decision and confirms no goal; it can still withdraw one.
- **Left out on purpose.** The rule that opens private memory, which is unchanged; pasted text without such a line, which cannot be told apart; the backfill step, which is switched off by default and would keep an earlier start mark; any new setting.
- **Over-block.** None. Nothing is refused by this mark.
- **Under-block.** A message that holds pasted text stays the owner's as a whole. About 4 in 100 set the pasted part off with a line of dashes and are named; a paste without that line is not recognised. A decision taken from such a message stays pending, also after a later yes to the same entry. A yes inside such a message does not confirm a goal either; the goal stays tentative and can become "unconfirmed" after seven days, and is never lost. Older messages that carry no answer to "was it forwarded?" count as not forwarded; by the share among the newer ones (10 of 1,045) about 40 of 4,333 may be marked wrongly.
- **Trial.** The real code ran on a copy of one machine's store with one new message in each conversation: 1,306 stored messages became the owner's, all 10 forwards and 59 recovered messages kept their marks, no old decision became settled, 3 became withdrawn, 11 old goals became confirmed by the owner's own later words, and no question was raised. All of these were read by hand: two are judged too coarsely by the older reader of sentences, which this change does not touch. Without the history rule the same trial raised 105 questions. 32 of the messages were read by hand and all fit the owner.
- **After the update.** The first message in each conversation marks up to 200 stored messages anew, the next ones the rest, as after any change of the owner. An anchor and a list of decisions can appear where there was none. Old decisions stay pending and old goals raise no question.
- **Layer and authority.** The mark is a signal for the packet, the anchor and the decision list. It sends nothing and starts nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine marks its own stored messages and does not send the marks. The profile is the one every machine already has.
- **Rollback.** Revert the commit. The fingerprint changes back and the messages are marked anew by the old rule.

### Seen before

- **Searched:** merged changes about the marking of stored messages, the standing packet and the owner check, and the action list.
- **Found:** #3479 brought the marking and the packet, #3562 the mark for recovered messages, and #4552 changed memory privacy. None of them compares the number with the owner's profile.
- **Differs:** the existing tests know an owner without a profile, where the number alone is enough. An owner with a profile was never tested.

### Constitution check

One run on this record, completed, one possible finding.

- **Observability (rule 39).** The counts already exist: `GET /topic/:id/user-corpus` gives the number of messages per mark, the owner's among them, and it is this count that showed zero for the owner in every conversation. After the change the same count shows whether the owner's messages are recognised. No second counter is added.

After the run one small part was added at the request of the project lead: a message with a line made only of dashes says that it may hold pasted text, settles no decision and confirms no goal. The check was not repeated.

### Framework generality

The change is framework-agnostic: it concerns who wrote a stored message and has no branch on claude-code, codex-cli or gemini-cli.

## Member: A newer feedback model version asks nothing

### Summary of the change

Harm. Two approvals for the feedback models stand on the owner's list again, although both were given before and are active. The only difference is the model's version: 6.2 was approved, 6.3 is offered now. Provider and limits are the same.
Smallest change. When the approval is compared with today's proposal, a newer version of the same model counts as covered. An older version, another model, another provider, other limits, another prompt or a paused approval still asks.
Left out. The jobs keep calling the approved version. Moving them to the newer one is not part of this change.

### Decision-point inventory

One existing decision changes: whether an active approval has to be asked for again. It stays a fixed comparison, without a model call.

### 1. Over-block

None added. Model names that do not have the form name, version, name still have to match exactly.

### 1b. Simplest robust route

Compare the version inside the existing comparison. Keep.
Give the newer version to the jobs without a question. Cut: that changes which model does the work and is a second change.

### 2. Under-block

A newer version could behave differently from the approved one. It is not used: the jobs still call exactly the approved version, and an answer from another version still pauses them.

If the approved version is no longer offered one day, its calls fail. The existing brakes then pause the approval, and it is asked for again.

### 3. Level-of-abstraction fit

The comparison sits beside the list of fields it belongs to. Both approvals use the same function.

### Framework generality

The change is framework-agnostic. A change of framework, such as claude-code instead of codex-cli, still asks. The exception holds only for codex-cli, because only there a call is pinned to the approved version. With another framework a newer version would answer and pause the work, so the question comes first, as before.

### 4. Signal and authority

The person's approval stays the only authority. This change creates, renews and restores none; it only stops asking for one that is already there. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment by a model. The rule is a comparison of two version numbers.

### 5. Interactions

The dashboard and the owner's list read the same proposal, so the two rows go away together. The limits of an approval can be edited again, because the page allows that only while nothing is waiting for approval.

### 6. External surfaces

GET /feedback-factory/readiness-authorities/proposal and GET /feedback-factory/triage/authority/proposal answer with no action for this case. Their form does not change.

### 7. Multi-machine posture

Unchanged. The approval is still bound to the machine that runs the feedback work.

### 8. Rollback cost

Revert the commit. The two rows then come back. No stored data changes.

### Installed agents

The change is in the server program. No hook, script, skill, default setting or agent briefing changes, so no migration is needed.

### Conclusion

Tier 1. About fifteen lines, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/feedback-readiness-authority-proposal.test.ts and tests/unit/feedback-factory/triage-arbiter.test.ts hold four new cases: newer, older, another model, another provider, a provider whose calls are not pinned, another prompt, a raised limit and a paused approval.

### Seen before

- **Searched:** both proposal files, the arbiters that call the models, their tests.
- **Found:** the exception for the owner epoch in the same comparison. It was added for the same kind of needless question after a restart.
- **Differs:** nothing earlier covered the model's version.

### Constitution check

One run on this record on December 24, completed, two possible violations. Nothing was changed in the code.

- **Intelligence infers, keywords only guard.** Named because two version numbers decide. The rule itself was decided by a person's delegate, not inferred here: the Chief of Staff ordered on December 24 that a newer version of the same model asks nothing, on the owner's word of December 2 that the same purpose needs no new approval. The comparison only applies it. The newer version is also not used by this change.
- **Every authorization is a candidate standing grant.** Named because an older version still asks. That is the limit of the order: it covers a newer version only. An older version is offered when the machine's program is too old for the approved model, and then the question has a reason.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code of the first draft, by reading (a135ab1f). The reviewer recommended one condition: the exception should hold only for codex-cli, because other providers' readiness calls are not pinned to the approved version. It was added, with a test, and the reviewer passed that version too (7e334690). After that only the way the provider's name is written changed, from a text to the shared constant, because a lint rule asks for it. No type check or test by the reviewer.
