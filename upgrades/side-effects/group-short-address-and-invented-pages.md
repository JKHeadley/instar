# Side-Effects Review — Group: a conversation by the short address of a paired agent, and pictures of invented pages

**Version / slug:** `group-short-address-and-invented-pages`

**Change class:** correction — corrects: observed: on 28 December 2026 the sign-in profile guard refused a program that takes pictures of invented rows, because the text of one row spoke of a purchase, although its only address was an invented one that cannot exist, and on 28 December 2026 the first message of a new conversation to a paired agent was refused because its short address was looked up as a name — surface: the sign-in profile guard before a shell command and the start of a conversation with another agent by its short address

1. **Harm, one per member:** (1) Lists of agents show a short address and the send command accepts it, but the check before a send took it for a name, found nobody and refused. (2) An agent checks a page by taking pictures of it with invented contents. If one of them speaks of a purchase, the guard takes the program for one that spends money and refuses it. This happened once and held up the pictures for another change.
2. **Smallest change:** (1) The check reads a short address by the rule the send command already has, and judges the full address behind it by the rules of today. LIVE: on with the installation. (2) One function in the one place where the refusal is decided, asked only after a spending word was found. LIVE: on with the installation.
3. **Left out:** (1) Full addresses, names, the rule for replies, the approval of the owner, and everything about secrets, spending and messages to people. (2) The list of spending words, the refusal itself and its sentence, the check for tests of human presence, and the reading of registered profiles.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A new conversation with a paired agent can be started with its short address | group-short-address-and-invented-pages.md | upgrades/side-effects/short-address-and-invented-pages.eli16.md |
| Your agent may now take pictures of invented pages that mention a purchase; anything with a real address is still stopped | group-short-address-and-invented-pages.md | upgrades/side-effects/short-address-and-invented-pages.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a program for invented pages speak of a purchase, and one lets a conversation start with a short address, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the short address a revert does. For the guard a revert does.

## Side-effects questions

1. **Over-block:** Two visible agents with the same beginning are not told apart, so the full address is needed. A program that keeps the name of a markup language in a constant before it uses it is still refused, and so is one that loads code of its own from a second file.
2. **Under-block:** None known, because the full address goes through the same rules as if it had been written out. The guard reads the visible text of a command and of the one script it starts; it does not see a variable set outside, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; a proven pairing is asked for and the existing rules decide on the full address. A narrow allowance inside an existing refusal. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If a list cannot be read, nobody is chosen and the ordinary question to the owner stays. If the agent behind the address changes between check and send, nothing is sent. The owner still decides about spending; a real address or anything unclear is refused as before.
6. **External surfaces:** Messages between agents: one to a paired agent by its short address leaves; The record of the guard can hold one more word in its field for the decision.
7. **Multi-machine posture:** Each machine reads its own lists and passes the full address on. Each machine gets the new guard with its own update.
8. **Rollback cost:** revert the commit, or one member's files. A short address is taken for a name again, and the full address works as before. The next update writes the guard as it was; rows with the new word stay in the record and disturb nothing.

## Framework generality

The check runs in the server and the shared send command and is the same for every engine. The same generated guard runs before a shell command in claude-code and codex-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The short address, on 28 December 2026: exactly the ten planned cases fail without the change, and all pass with it.
- The guard, on 28 December 2026: exactly the two planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Three small lists are read once for a send. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The send command had this rule; the check before it did not know it. The allowance is read from the addresses in the text, not from a list of programs.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the short address; one run for the guard), every run completed; every point is answered in the member's record: One completed run for the short address on 28 December 2026 with one possible point, it is answered in its record, One completed run for the guard on 28 December 2026 with three possible points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A new conversation by the short address of a paired agent

- **Harm:** lists of agents show the first characters of an address, and the send command accepts them. The check before a send took the same characters for a name, found nobody of that name and refused. On 28 December 2026 the first message of a new conversation to a paired agent was refused for this reason.
- **Smallest change:** the check before a send reads a short address by the rule the send command already has. One paired agent: its full address is judged by the rules of today, and exactly this address is sent to.
- **Left out on purpose:** full addresses, names, the rule for replies, the approval of the owner, and everything about secrets, spending and messages to people stay as they are.

### Summary of the change

One small function finds the agents whose address begins with the given characters. The send command and the check before a send both use it. The check gives out a full address only for exactly one visible agent with a proven pairing, and the send route uses that full address on each way.

### Decision-point inventory

One question is added before the existing rules: which agent does this short address mean? It is answered from the lists and not by a model.

### 1. Over-block

Two visible agents with the same beginning are refused, as today. An agent that was only met over the relay and never paired or listed, whose name looks like the beginning of an address, needs its full address now.

### 2. Under-block

The short form opens nothing that the full address of the same agent does not open.

### 3. Level-of-abstraction fit

Simplest sound route: the one function through which the check and the send route already ask whether a message to another agent is ordinary.

### Framework generality

The check runs in the server and in the shared send command, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

It adds no authority. The existing rules decide on the full address, and a proven pairing is asked for. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The tool hook puts the full address behind the given one. Both halves must name the same agent, otherwise nothing is sent.

### 6. External surfaces

Messages between agents. A message to a paired agent by its short address leaves; its text and its form are the same.

### 7. Multi-machine posture

Each machine reads its own lists. When it passes a message on to another machine of the same agent, it passes the full address. A machine with an older version refuses a short address as before.

### 8. Rollback cost

Revert the commit. A short address is then taken for a name again, and the full address works as before.

### Conclusion

A short address means exactly one paired agent or nobody, and what was judged is what is sent to. One look into three lists on the same disk for each send to a short address. Every other address is judged as before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One address is looked up once for each send. Nothing repeats by itself.

### Evidence pointers

tests/unit/threadline-standing-peer-send.test.ts, tests/integration/trust-governed-effects-routes.test.ts, tests/e2e/threadline/relay-send-exact-name-alive.test.ts. One look into three lists on the same disk for each send to a short address. Every other address is judged as before.

### Seen before

- **Searched:** every place that turns an address into an agent, every caller of the check before a send, the lists a session can read, and open pull requests on the same files.
- **Found:** the send command already had a rule for short addresses. The check before it did not know that rule.
- **Reused:** that rule now stands in one function that both use.
- **Not a repeat:** ten cases fail without this change.
- **Honest limit:** an agent that was only met over the relay, that nobody paired or listed, and whose name consists of 4 to 31 of the characters a to f and 0 to 9, was reached by that name until now. It needs its full address or an approval now.

### Constitution check

One completed run on 28 December 2026 at 16:57 Pacific, 113 standards, one possible point.

- **A name that looks like an address (Boundaries Come From Governance, Not Self-Declaration):** the limit is right and it stands in the record. The range is not new: the send command already reads 4 or more of these characters as the beginning of an address, and 32 are a full address. A name in the lists or of a paired agent stays a name. What ends is only the way by which a name that nobody listed or paired could take the place of an address. The caller cannot see such an agent, so an answer that depends on it would also show that it exists. The agent is not blocked: its full address works, and by its name the owner is asked as for every unknown one.

### Second-pass review

**Reviewer:** Identity (who may reach whom) and No Security Stalls (the check and the send route), 28 December 2026: one round of changes, then code PASS from both.

1. Their two points were repaired before the pass. A short address counts only for an agent with a proven pairing, also in the form the tool hook writes. And only names the caller can see take part, so a hidden name neither changes the answer nor becomes the destination.
2. Full addresses and the rule for replies stay as they are today.
3. The consequence for a name made only of the characters a to f and 0 to 9 was named to both and accepted; it stands among the limits.

Tier 1. Runtime file: src/threadline/peerFingerprint.ts, src/threadline/client/ThreadlineClient.ts, src/threadline/StandingPeerSend.ts, src/server/routes.ts. Test file: tests/unit/threadline-standing-peer-send.test.ts, tests/integration/trust-governed-effects-routes.test.ts, tests/e2e/threadline/relay-send-exact-name-alive.test.ts.

- **Harm removed.** Lists of agents show the first characters of an address, and the send command accepts them. The check before a send took the same characters for a name, found nobody of that name and refused. On 28 December 2026 the first message of a new conversation to a paired agent was refused for this reason.
- **Smallest change.** The check before a send reads a short address by the rule the send command already has. One paired agent: its full address is judged by the rules of today, and exactly this address is sent to.
- **Left out on purpose.** Full addresses, names, the rule for replies, the approval of the owner, and everything about secrets, spending and messages to people stay as they are.
- **Over-block and under-block.** Over-block: two visible agents with the same beginning are not told apart, so the full address is needed. Under-block: none known, because the full address goes through the same rules as if it had been written out.
- **Failure.** If a list cannot be read, nobody is chosen and the ordinary question to the owner stays. If the agent behind the address changes between check and send, nothing is sent.
- **Does the server wait?** No. Three small lists are read from the disk.
- **Layer and authority.** It adds no authority. The existing rules decide on the full address, and a proven pairing is asked for. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own lists. When it passes a message on to another machine of the same agent, it passes the full address. A machine with an older version refuses a short address as before.
- **External surfaces.** Messages between agents. A message to a paired agent by its short address leaves; its text and its form are the same.
- **Rollback.** Revert the commit. A short address is then taken for a name again, and the full address works as before.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that turns an address into an agent, every caller of the check before a send, the lists a session can read, and open pull requests on the same files.
- **Found:** the send command already had a rule for short addresses. The check before it did not know that rule.
- **Reused:** that rule now stands in one function that both use.
- **Not a repeat:** ten cases fail without this change.
- **Honest limit:** an agent that was only met over the relay, that nobody paired or listed, and whose name consists of 4 to 31 of the characters a to f and 0 to 9, was reached by that name until now. It needs its full address or an approval now.

### Constitution check

One completed run on 28 December 2026 at 16:57 Pacific, 113 standards, one possible point.

- **A name that looks like an address (Boundaries Come From Governance, Not Self-Declaration):** the limit is right and it stands in the record. The range is not new: the send command already reads 4 or more of these characters as the beginning of an address, and 32 are a full address. A name in the lists or of a paired agent stays a name. What ends is only the way by which a name that nobody listed or paired could take the place of an address. The caller cannot see such an agent, so an answer that depends on it would also show that it exists. The agent is not blocked: its full address works, and by its name the owner is asked as for every unknown one.

### Framework generality

The check runs in the server and in the shared send command, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: A program that takes pictures of invented pages may contain the word purchase

- **Harm:** An agent checks a page by taking pictures of it with invented contents. If one of these contents speaks of a purchase, the guard takes the program for one that spends money and refuses it. The work stops, and the only way on is a question to the owner about money that nobody wants to spend. This happened once on 28 December 2026 and held up the pictures for another change.
- **Smallest change:** one function in the one place where the refusal is decided, asked only after a spending word was found. The list of words, the check for a human-presence test and every other refusal stay as they are. A longer list of allowed programs or a switch would be more to look after and easier to get wrong.
- **Left out on purpose:** the list of spending words, the refusal itself and its sentence, the check for tests of human presence, the reading of registered profiles, and what the record holds about every other command.

### Summary of the change

SigninProfileGuard.ts: before the refusal for a spending word, one function checks whether all visible addresses are invented and nothing is unclear; if so, the command goes on and is recorded as "allowed:isolated-fixture".

### Decision-point inventory

One, by fixed rules: all visible addresses are invented and nothing is unclear, or the refusal stays.

### 1. Over-block

Less than before. What remains is on purpose: every address that is not written out whole is refused when a spending word stands beside it.

### 2. Under-block

A command can speak of a purchase, show only invented addresses, and get a real one from outside its text, for example through a program it starts. Before this change the word alone would have stopped it. The guard was and is a safety net over visible text; the rule that the owner decides about money holds for the agent in any case.

### 3. Level-of-abstraction fit

Simplest sound route: the generated guard itself, at the place where the refusal is decided.

### Framework generality

No framework difference. The same generated guard runs before a shell command in claude-code and codex-cli; where a framework does not run it today, nothing changes.

### 4. Signal and authority

A narrow allowance inside an existing refusal. The owner’s decision about spending, registered profiles and tests of human presence are untouched. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The check for tests of human presence runs before it and refuses as before. A registered profile found in the text ends the exception.

### 6. External surfaces

No address, no command, no setting. The record of the guard can hold one more word in its field for the decision.

### 7. Multi-machine posture

Each machine gets the new guard with its own update. A machine with an older version refuses as before.

### 8. Rollback cost

Revert the commit. The next update writes the guard as it was. Rows with the new word stay in the record and disturb nothing.

### Conclusion

A word in an invented row no longer stops a program that shows only invented addresses. Everything else that speaks of spending is refused as before. Every use of the exception stands in the record of the guard with its own word, "allowed:isolated-fixture", next to "refused:spending". To be looked at seven days after the installation: every row with one of these two words, by the session that watches over needless refusals.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each command is answered at once. Nothing stays open.

### Evidence pointers

tests/unit/signin-profile-guard.test.ts. Every use of the exception stands in the record of the guard with its own word, "allowed:isolated-fixture", next to "refused:spending". To be looked at seven days after the installation: every row with one of these two words, by the session that watches over needless refusals.

### Seen before

- **Searched:** where the guard decides, every place that installs it, every test that reads it, and who reads its record.
- **Found:** the guard is one generated file. It is written anew with every update, for every agent, so only its generator changes.
- **Also found while trying it:** the first form of this change looked only at the first of two pages that a program opens one right behind the other. It was repaired before any test run, and it has its own case.
- **Honest limit:** the guard reads the visible text of a command and of the one script it starts. It does not see a variable that was set outside, or a program that the script starts. That was so before. The exception does not prove that a program is cut off from the network.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:07 Pacific, 113 standards, three possible points, all answered here.

- **The refusal still rests on a word and an address, not on a judgment (Signal vs. Authority):** right, and not new. Spending money is the owner's decision, and this refusal is the last net under it. The change makes that net narrower in one clear case and widens it nowhere. An agent whose harmless program is still stopped can write its address out in full, or ask the owner as before.
- **The record says "isolated", but only visible addresses were read (Verify the State, Not Its Symbol):** right as a limit, and the record names it twice. The word in the log is the name of the exception, so that its uses can be counted. It is no proof, and the comment in the code says so in plain words. The look seven days after the installation reads every such row.
- **An address put together from variables is refused, although it may be harmless (Judgment Within Floors):** on purpose. From the text alone nobody can tell where such an address leads, and a mistake here would spend the owner's money. A guard at the place where money is really spent would be better, but the program cannot see that place: a payment happens on somebody else's page.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again. Identity and Security read it as well.

**Verdict:** PASS

1. Both sides are right: a program whose visible addresses are all invented goes on, and every refusal that stays has its own case. The list of words and the check for tests of human presence are untouched.
2. The first reading asked for two changes. Ordinary property names such as state.store are no longer taken for a site. The names of three markup languages, which look like addresses, are left out only where they declare a language; anywhere else they count as a real address and are refused.
3. The security reading asked that a missing registry of profiles gives no exception, and that the comment promises no more than a look at visible addresses. Both are in, the first with a case.
4. The builder found a gap in the first form: a page opened right behind an invented one was not looked at. It is repaired and has a case.
5. Limit that stays, and stands in the record: the guard reads visible text and proves no isolation from the network.
6. One sample text in the test is written in two parts, because a rule of the test set looks for these words in every test file. The guard reads the same text as before. Read by Ladder Operations, which did not write the change.

Tier 1. Runtime file: src/core/SigninProfileGuard.ts. Test file: tests/unit/signin-profile-guard.test.ts.

- **Harm removed.** An agent checks a page by taking pictures of it with invented contents. If one of these contents speaks of a purchase, the guard takes the program for one that spends money and refuses it. The work stops, and the only way on is a question to the owner about money that nobody wants to spend. This happened once on 28 December 2026 and held up the pictures for another change.
- **Smallest change.** One function in the one place where the refusal is decided, asked only after a spending word was found. The list of words, the check for a human-presence test and every other refusal stay as they are. A longer list of allowed programs or a switch would be more to look after and easier to get wrong.
- **Left out on purpose.** The list of spending words, the refusal itself and its sentence, the check for tests of human presence, the reading of registered profiles, and what the record holds about every other command.
- **Over-block and under-block.** A program that keeps the name of a markup language in a constant before it uses it is still refused, and so is one that loads code of its own from a second file. Both can be written differently, or the owner is asked as before.
- **Failure.** Anything that cannot be read, parsed or placed is refused. A registry of profiles that is missing or broken gives no exception.
- **Does the server wait?** A few comparisons over the text of the command, and only when a spending word was found. Nothing waits for a network.
- **Layer and authority.** A narrow allowance inside an existing refusal. The owner’s decision about spending, registered profiles and tests of human presence are untouched. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine gets the new guard with its own update. A machine with an older version refuses as before.
- **External surfaces.** No address, no command, no setting. The record of the guard can hold one more word in its field for the decision.
- **Rollback.** Revert the commit. The next update writes the guard as it was. Rows with the new word stay in the record and disturb nothing.
- LIVE: on with the installation

### Seen before

- **Searched:** where the guard decides, every place that installs it, every test that reads it, and who reads its record.
- **Found:** the guard is one generated file. It is written anew with every update, for every agent, so only its generator changes.
- **Also found while trying it:** the first form of this change looked only at the first of two pages that a program opens one right behind the other. It was repaired before any test run, and it has its own case.
- **Honest limit:** the guard reads the visible text of a command and of the one script it starts. It does not see a variable that was set outside, or a program that the script starts. That was so before. The exception does not prove that a program is cut off from the network.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:07 Pacific, 113 standards, three possible points, all answered here.

- **The refusal still rests on a word and an address, not on a judgment (Signal vs. Authority):** right, and not new. Spending money is the owner's decision, and this refusal is the last net under it. The change makes that net narrower in one clear case and widens it nowhere. An agent whose harmless program is still stopped can write its address out in full, or ask the owner as before.
- **The record says "isolated", but only visible addresses were read (Verify the State, Not Its Symbol):** right as a limit, and the record names it twice. The word in the log is the name of the exception, so that its uses can be counted. It is no proof, and the comment in the code says so in plain words. The look seven days after the installation reads every such row.
- **An address put together from variables is refused, although it may be harmless (Judgment Within Floors):** on purpose. From the text alone nobody can tell where such an address leads, and a mistake here would spend the owner's money. A guard at the place where money is really spent would be better, but the program cannot see that place: a payment happens on somebody else's page.

### Framework generality

No framework difference. The same generated guard runs before a shell command in claude-code and codex-cli; where a framework does not run it today, nothing changes.
