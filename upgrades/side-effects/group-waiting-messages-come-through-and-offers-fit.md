# Side-Effects Review — Group: waiting messages come through again, and first offers fit the person

**Version / slug:** `group-waiting-messages-come-through-and-offers-fit`

**Change class:** correction — corrects: observed: a case on the code of 29 December 2026 shows that tries which never ended the old part that receives Telegram messages use up its limit of three restarts, so it stays old for a day; on 29 December 2026, three minutes after the first reply, a new person got one unasked message with nine outside services of six lines each; in a test on 29 December 2026 a refused message that came again was answered as delivered although the session never got it — surface: Telegram messages come through again by themselves after an update to another main version and the first offer of outside services in a chat, and one sentence on the page of a service and a message a person sends to an agent on Telegram

1. **Harm, one per member:** (1) When the server moves to another main version, the part that receives Telegram messages must start anew. A try that never ended the old one counted as a restart, so after three tries it stayed old for a day, and the messages of the owner waited without a word that helps. (2) A new person who had just seen the first result got one long list of outside services, with what each one gives, what leaves the computer, its cost and the backup, although nothing in the conversation had asked for them. A yes given to get rid of it is not a choice. (3) A session can refuse a message before anything is typed, for example while the server shuts down. The server had already noted the message as delivered, for ten minutes. When the same message came again it was held back as a repeat and answered as delivered. The session never saw it. This was shown in a test; no such case is known from daily use.
2. **Smallest change:** (1) Only a restart that really happened counts, and when messages still wait after five minutes the server starts one repair and tells the owner once. LIVE: from the next start of the server and of the receiving part. (2) At most three lines, one for each service that something in the own messages of the person asks for; the details come when the person names one, and if nothing fits, nothing is sent. The page of a service says which PIN it means. LIVE: with the installation. (3) When a session has refused a message for certain before typing, the note is taken out again, and the same message may come once more. LIVE: on with the installation.
3. **Left out:** (1) The limit of three restarts in 24 hours stays; no new setting, no new route, no new stored file. (2) The page where a person says yes or no, apart from the sentence about the PIN; the rule that a no stays a no; and the offers after a real problem. Services somebody has already answered are not touched. (3) A send whose outcome nobody knows: there the note stays, because a repeat could reach the session twice. The two ways of refusing that do not say for certain that nothing was typed also stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only real restarts use up the limit, and the owner hears when messages wait | group-waiting-messages-come-through-and-offers-fit.md | upgrades/side-effects/waiting-messages-come-through-and-offers-fit.eli16.md |
| A new person gets a few short offers that fit, not a long list | group-waiting-messages-come-through-and-offers-fit.md | upgrades/side-effects/waiting-messages-come-through-and-offers-fit.eli16.md |
| A message a session refused may come again | group-waiting-messages-come-through-and-offers-fit.md | upgrades/side-effects/waiting-messages-come-through-and-offers-fit.eli16.md |

`routes.ts` gets the notice for waiting messages of S2370 and the connection of the offers of S2455, at different places. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is about a message that a person writes or gets, and only one file is shared, at different places, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S2370 and S2455 change different routes of the same file, and neither reads what the other writes.
- **Which setting removes it?** For the receiving part a revert is enough. For the offers a revert is the way back. For the messages a revert does.

## Side-effects questions

1. **Over-block:** A receiving part that is started anew three times a day for this reason and is still old stays old until a session repairs it; that limit is wanted. A service that would have helped is not offered while nothing the person wrote asks for it; the full list always names it. The change refuses nothing new; it lets a message through that was held back.
2. **Under-block:** When nobody writes, nobody hears that messages would wait; then none does. The small model can choose a service that does not fit; that costs one line, never a yes. After an unknown outcome a message that did not arrive is still held back for ten minutes.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the message of a proven sender starts the timer; nobody gets a new right. The choice only decides which line is shown; the yes stays with the owner on the existing page. Who may send a message to a session is not touched. See docs/signal-vs-authority.md.
5. **Interactions:** S2370 and S2455 change different routes of the same file, and neither reads what the other writes. It decides whether a message reaches the server at all; the change for refused messages begins only after that, at the session. The offers read messages in the one private chat they go to; none of the other members touches them. An older refusal is forgotten before each new message, so it says nothing about the next one.
6. **External surfaces:** One notice to the owner in plain words with a link, instead of a technical line; Fewer and shorter offers in the chat, and one sentence on the page of a service; A second try after a clear refusal arrives.
7. **Multi-machine posture:** Only the machine that receives Telegram messages refuses any, so one machine tells, once. Only the machine that owns the conversation looks and sends; what was offered lies in the ledger the machines share. The note says what was typed into one session, and only the computer it runs on can type into it.
8. **Rollback cost:** revert the commit, or one member's files. After a revert every try counts again; an optional field stays in one small file and older code does not read it. After a revert the long list comes back; the new fields in the ledger are ignored. After a revert the note stays after a refusal again; nothing is stored.

## Framework generality

The receiving part belongs to Telegram and works the same for each agent program. The choice runs through the shared model interface; an engine that cannot promise to keep no record is not asked. The note of a delivery is kept the same way for every agent program.

## Self-action

unbounded-self-action: one timer of five minutes is added.

## Tests

- On the old code exactly 9 of the 101 cases of the eight test files fail. With the change all 101 pass, three more times on the final text, and all 95 test files that name a changed part passed in one full run joined with main.
- Without the change and joined with the main line exactly 26 of the 146 cases of the nine test files fail, and one new file cannot load. With it all 4585 cases of the 299 named files pass on hosted machines, none skipped.
- Without the change and joined with the main line exactly the three planned cases fail. With it all 4,107 cases of its own 244 files pass on Linux; three more are skipped there because they need a voice tool.

## 6b. Operator-surface quality

No page for the receiving part; the notice is a message. One sentence stands below the field for the PIN on the page of a service. No page for the messages changes.

## 6c. Delight the user

What a person writes arrives, and what they are offered fits them.

The pictures come from a real browser with invented content.

The page of a service with the field for the PIN, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/first-offers-that-fit-the-person/before-pin-390.png
- After: upgrades/side-effects/shots/first-offers-that-fit-the-person/after-pin-390.png

- Before: upgrades/side-effects/shots/first-offers-that-fit-the-person/before-pin-1280.png
- After: upgrades/side-effects/shots/first-offers-that-fit-the-person/after-pin-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One timer of five minutes is added for messages that wait; it ends when a message comes through and starts one repair and one notice for each case. The receiving part gets one timer of five minutes that ends when a message comes through; it starts one repair and one notice for each case. The look for offers runs only after a new message of the owner, at most once an hour. The messages get no retry of their own.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Only real restarts use up the limit, and the owner hears when messages wait: 2026-12-26 #5327 "A sender hears that the owner stopped the conversation"; 2026-12-26 #5327 "Group: a sender hears that the owner stopped the conversation"; 2026-12-29 #5667 "A conversation whose fresh start fails is started again".
  - A new person gets a few short offers that fit, not a long list: 2026-12-27 #5472 "An owner who only uses the app also gets the first list of outside services"; 2026-12-27 #5472 "An owner who only uses the app is asked once more when a real problem shows up"; 2026-12-27 #5503 "Inside the app, Approve on your phone opens the card at once".
  - A message a session refused may come again: 2026-12-28 #5540 "Group: a late answer says which message it was written after"; 2026-12-25 #5167 "A message to a one-shot run is refused at once"; 2026-12-25 #5167 "Group: a message to a one-shot run is refused at once".
- **Differs:** The limit keeps its size and only counts correctly; the notice uses the common way for notices about an outage. The first list and the list of the app each chose by themselves before; both now ask one function by what the person wrote. The note and its ten minutes were there; taking it out after a clear refusal is new.

## Constitution check

Checked for each change by 30 December 2026 (one check for the receiving part; one check for the offers; one check for the messages), every run completed; every point is answered in the member's record: One completed check for the receiving part with eight points, each answered in its record, One completed check for the offers with nine points, all answered in its record, One completed check for the messages with three possible points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/first-offers-that-fit-the-person/before-pin-390.png, upgrades/side-effects/shots/first-offers-that-fit-the-person/after-pin-390.png, upgrades/side-effects/shots/first-offers-that-fit-the-person/before-pin-1280.png, upgrades/side-effects/shots/first-offers-that-fit-the-person/after-pin-1280.png. Before, the field says only "Your PIN". Now below it stands "This is your dashboard PIN. It was made when I was installed. If you don’t have it, ask me in our chat how to get it." The button and the way to say no are as before. The service Paper Boats is invented.

## Member: Only real restarts use up the limit, and the owner hears when messages wait

### What this change holds

Harm. When the server moves to another main version, the part that receives Telegram messages must start anew. A try that never ended the old one counted as a restart, so after three tries it stayed old for a day, and the owner's messages waited without a word that helps.
Smallest change. Only a restart that really happened counts, and when messages still wait after five minutes the server starts a repair and tells the owner once.
Left out. The limit of three restarts in 24 hours stays; no new setting, no new route, no new stored file.

### Decision points

Two. **Does this try count towards the limit?** Only when the record says that the old process ended for it. **Do messages wait?** A refused message with words or files starts one timer of five minutes; a pin or a topic's new name does not, because nobody keeps it for later. A message that comes through ends the timer and closes the notice.

### Over-block and under-block

Over-reach: a lifeline that is started anew three times a day for this reason and is still old stays old until a session repairs it; that limit is wanted. Under-reach: when nobody writes, nobody hears that messages would wait. Then none does.

### Failure modes

Nobody watches over the lifeline, or a restart is already under way: the try is refused, as before; it no longer counts. The newest refused try replaces the one before it in the record, so many of them cannot push the real restarts out of its fifty places. Entries written before this change do not say whether the process ended; they do not count. No session can be started: the notice goes out without the words "I'm repairing it". No address can be made: it goes out without a link. The owner just got three other notices: this one waits, and it is offered again every five minutes until it is out or a message comes through. A message comes through while the repair session is starting: nothing is said. A notice whose sending failed without a clear answer is not offered again, because it may have arrived; and if raising it fails altogether, it stays in the log until a message comes through and the next case starts. The server starts anew within the five minutes: the timer is gone, and the next refused message starts it again. An older lifeline still sends its own technical line until it has been started anew once.

### Self-action

`one repair session and one notice per case`: the timer stays set until a message comes through; a notice that waits is offered again without a second repair session; and the notice has one name, so a restart of the server does not tell it a second time.

### Class-Closure Declaration

`refused-attempt-counted-as-done`: guard, a series of refused tries leaves all three restarts free, and real ones still use them up (tests/unit/lifeline/rateLimitState.test.ts).

### Signal vs authority

No judgement is added. Both are facts: the process ended or not, a message came through or not.

### Multi-machine posture

Machine-local by design: the lifeline and the server it talks to run on the same machine, and only the machine that receives Telegram messages refuses any. So one machine tells, once.

### Team posture

Only a proven sender's message starts the timer. The notice goes the way of the other notices about an outage, to the owner. No permission changes.

### Rollback cost

Take the commit back. The record keeps an optional field that older code does not read.

### Seen before

- **Searched:** the limit on restarts, the notices about messages that wait, and the earlier work on a server and a lifeline of different versions.
- **Found:** the limit with its record, the technical line in the lifeline, and the common way for notices about an outage.
- **Differs:** the limit keeps its size and only counts correctly; the notice uses the common way and comes from the server, because the old part cannot tell that it is old.

### Constitutional review

One run on 29 December 2026 over the whole text and the change: eight findings, each answered.
- **Judgment Within Floors** (three restarts in 24 hours): the limit stands as before and keeps a broken part from being started for ever. This change makes its count true; behind the limit a session now looks, which can judge.
- **Judgment Within Floors** (five minutes also when the restart was refused at once): the server does not hear why; a wait that is longer than every ordinary restart keeps the owner from a needless notice.
- **Judgment Within Floors** (one repair per case): when no session could be started, the notice goes out all the same and does not promise a repair. A series of sessions for one fault would be worse than one that is seen.
- **Verify the State, Not Its Symbol** (a rename that comes through closes the case): it comes through only when both versions fit again. From then on the waiting messages are handed over by the same part, and they keep their own way of reporting a failure.
- **Close the Loop** (a restart of the server forgets the timer): the messages stay on disk and the next refused one starts the timer again. A notice that already stands has its name, so it is neither lost nor told twice.
- **Self-Heal Before Notify**: the healing by itself comes first, that is the restart, tried for five minutes. Then the owner may know, because they are writing to somebody who does not answer.
- **Every Warning Has a Path** (no link when no address can be made): the notice then still says that the messages will be answered, and nothing is asked of the owner.
- **No Unbounded Loops** (refused tries have no pause): each needs a message that was sent, so their number is that of the messages; a refused try starts nothing and takes one line in the record.

### Second-pass review

**simplestRobustRoute** Outcome: messages come through again without a person's help, and if not, the owner knows. Failure prevented: a day of waiting messages after three tries that did nothing. Simpler route: only the corrected count; it fails for every other reason why the old part stays, and then nobody would hear it. Guard: the case with a refused message, five minutes, one repair, one notice, and its close.

**Reviewer:** Read whole by a session that did not write it. It found that refused tries could push real ones out of the record, that a pin would have given a false alarm, and that the notice might not close where an older way of notices is used. All three are repaired here with cases. A later full run showed that a notice over the limit of three in ten minutes was lost; the repair was read again, and the reader asked for the case that proves its wiring.

### Evidence

- All 95 test files that name one of the changed parts are green on the final text, in one full run of the whole suite joined with main; none of their cases was left out.
- The eight new and changed test files hold 101 cases. They were run three more times on the final text, all green.
- On the old code 9 of these 101 cases fail: three unit cases, two integration cases and four in the end-to-end file. In that file one is the new case; the other three fail because they share its server and find what it left behind.
- The cases of the new notice itself stay green in that comparison, because its file does not exist in the old code and was kept so that the rest could be compiled.
- The types of the whole program are green for both texts.

## Member: A new person gets a few short offers that fit, not a long list

- **Harm:** a new person who had just seen the first result got one long list of outside services. It named what each one gives, what leaves the computer, its cost and the backup, for all of them at once, although nothing in the conversation had asked for them. Nobody reads that on a phone, and a yes given to get rid of it is not a choice.
- **Smallest change:** at most three lines, one for each service that something in the person's own messages asks for. The details come when the person names one. If nothing fits, nothing is sent. The page of a service gets one sentence about its PIN.
- **Left out on purpose:** the page where a person says yes or no, apart from one sentence about the PIN, the rule that a no stays a no, and the offers after a real problem stay as they are. Services somebody has already answered are not touched.

### Summary of the change

offerChoice.ts asks one small question about the newest messages of the owner and accepts only an open service together with the number of an existing message. offerList.ts writes the short lines. The routes send them, give the details on request and record what was shown.

### Decision-point inventory

One: does something the person wrote ask for one of the open services? A small model answers. The server checks the form of the answer and sends nothing when it does not hold.

### 1. Over-block

Nobody is stopped. Every service stays on its page, in the app and in "show all".

### 2. Under-block

A line may miss what the person meant. It approves nothing and is sent once.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that already decides what is offered first; both ways an offer can leave ask it.

### Framework generality

The choice runs through the shared model interface, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli. An engine that cannot promise to keep no record is not asked, and its agent sends no offers beyond the one general line.

### 4. Signal and authority

No new authority. The choice only decides which line is shown. The yes stays with the owner on the existing page, with the existing check. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

A small model reads at most twenty of the owner's own messages from their one private chat, with secrets removed, through the agent's own subscription and without a record. It names open services and the message that asks for each. It never says yes for the person, and a doubtful answer gives no offer.

### 5. Interactions

Choosing takes a moment, and the person can answer or look something up meanwhile. So what is still open is read again right before anything is written or sent. Offers after a real problem use the same ledger and are not changed. The reminder about a backup keeps its own way. What was shown on request counts as offered, so it does not come again as news.

### 6. External surfaces

The first offer in Telegram or the app, the details on request, and one sentence about the PIN on the page of a service.

### 6b. Operator-surface quality

The page on which a person says yes or no to one service gets one sentence, right under the PIN field. It says which PIN is meant, where it comes from, and how to get it. What the page shows about the service, the two answers and the check stay as they are.

### 6c. Delight the user

A person who never heard of a PIN no longer stands before a field they cannot fill.

1. Clear visual hierarchy: the service still leads, the sentence is small and stands at its field.
2. One obvious next action: whoever has no PIN reads the one thing to do, which is to ask in the chat.
3. Calm spacing and type: it uses the size and colour of the other small notes of the page.
4. No internal ids or raw formatting: plain words only.
5. On a phone the sentence wraps and pushes nothing off the side.

The pictures show an invented service.

The end of the page of an invented service. Phone

- Before: upgrades/side-effects/shots/first-offers-that-fit-the-person/before-pin-390.png

![Before: the PIN field of an invented service. Phone](shots/first-offers-that-fit-the-person/before-pin-390.png)

- After: upgrades/side-effects/shots/first-offers-that-fit-the-person/after-pin-390.png

![After: the PIN field of an invented service. Phone](shots/first-offers-that-fit-the-person/after-pin-390.png)

The end of the page of an invented service. Computer

- Before: upgrades/side-effects/shots/first-offers-that-fit-the-person/before-pin-1280.png

![Before: the PIN field of an invented service. Computer](shots/first-offers-that-fit-the-person/before-pin-1280.png)

- After: upgrades/side-effects/shots/first-offers-that-fit-the-person/after-pin-1280.png

![After: the PIN field of an invented service. Computer](shots/first-offers-that-fit-the-person/after-pin-1280.png)

### 7. Multi-machine posture

Only the machine that owns the conversation looks and sends. What was offered lies in the ledger that is already shared between the machines.

### 8. Rollback cost

Revert the commit. The new fields in the ledger are ignored by the older version.

### Conclusion

A new person is offered little, only what something they wrote asks for, and can see everything on request. Before: a new agent was tried on 29 December 2026 and sent one message with nine services, unasked. With the change, the real routes were walked with an invented person and invented messages: a greeting brought nothing, a wish for reports brought one line, a later wish brought two, and "show all" named all nine in one short message of 1,221 characters. An old undelivered list was no longer sent in pieces.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most one look an hour, and only after a new message. At most three lines at a time, each service once, and one general line once.

### Evidence pointers

tests/e2e/mobile-telegram-free-alive.test.ts, tests/integration/recommended-services-offers.test.ts, tests/integration/recommended-services-reoffers.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/provenance-coverage-ratchet.test.ts, tests/unit/recommended-services-offer-choice.test.ts, tests/unit/recommended-services-offers.test.ts, tests/unit/recommended-services-wiring.test.ts, tests/unit/sec135-service-yes-page.test.ts. Before: a new agent was tried on 29 December 2026 and sent one message with nine services, unasked. With the change, the real routes were walked with an invented person and invented messages: a greeting brought nothing, a wish for reports brought one line, a later wish brought two, and "show all" named all nine in one short message of 1,221 characters. An old undelivered list was no longer sent in pieces.

### Seen before

- **Searched:** the store of offers, both ways an offer leaves the server, the app's list, the page of a service, and open pull requests.
- **Found:** the first list and the app's list each chose by themselves; both now ask one function.
- **Reused:** the ledger that sends each offer once, the existing page for the yes, the existing removal of secrets and the agent's own subscription.
- **Not a repeat:** no earlier change chose by what the person wrote.
- **Honest limit:** if one engine gives no answer in time and the next one refuses, that can be read as "nothing fits". The same messages are then looked at again only after the next new message.

### Constitution check

One completed run on the record on 29 December 2026 at 18:08 Pacific, 113 standards, nine possible points, all answered here:

- **At most three lines (Judgment Within Floors):** kept, with a harm that was really seen: on 29 December 2026 a new person got nine services in one message, unasked. What fits is a judgment, and three is only the limit of one message. A fourth wish is not lost: "show all" stands in the same message, and the agent shows any service the person names at once.
- **At most one look an hour (Judgment Within Floors):** no wish is lost by it. A message written within the hour stays unread and is looked at when the hour is over, without a new message. It limits only what the agent offers unasked. A person who asks directly gets the details from the agent at once.
- **Twenty messages (Never Silently Cut the Data a Decision Depends On):** this is a limit of privacy, not of size: the reader of private messages gets no more than it needs. Because at most one list goes out in a week, a wish that is older than the newest twenty can be missed; asking the agent for it always works. One message longer than 4,000 characters is left out whole and never cut in the middle; then nothing is offered.
- **Only the person's own words are read (Intelligence Infers, Keywords Only Guard):** right, and wanted: nothing the agent wrote may count as a wish of the person. A "yes" to something the agent described is handled by the agent in the conversation, which shows the details.
- **An engine that always keeps a record (Framework-Agnostic, and One Provider Is Enough; two points):** kept. Private messages are not handed to an engine that stores them. Such an agent loses only the unasked line. The general line after a week, the details, "show all", the page and the setup work the same there.
- **No record of the question (Decision Provenance & Outcome Review):** the call is declared as one that keeps no record, for the same reason. What was chosen and shown, and what the person answered, is in the ledger. Why something was not chosen cannot be looked up later.
- **No answer in time, then a refusal (A Refusal Stays a Refusal):** named as a limit. It is not written down anywhere as "nothing fits", and no service is marked. The only effect is that the next look waits for the next message.
- **Seen by a person (Live-User-Channel Proof Before Done):** right, and it is said: after the installation the walk of 29 December is repeated on a throwaway agent with an invented person. Until then nobody calls it seen.

### Second-pass review

**Reviewer:** Claude Builder One on 29 December 2026 and Identity and Security Levels on 30 December 2026, two other sessions of the same agent. They wrote none of the change, the cases or this record.

**Verdict:** PASS on the code, read, no test and no type check run by the readers

1. The first reading asked for two changes, and both were made. An old list of nine services that was never delivered is no longer sent in pieces. A service whose details were shown on request is not offered again as news.
2. A failed write of the ledger no longer claims that nothing was sent. An engine that always keeps a record is not asked, and that is no error.
3. The case for such an engine uses the real refusal and not a copy of it.
4. After the move to the newest main the reader compared both versions by program. Outside the points named here all own lines are the same. The cases of the new part stand in a file of their own, with nothing added or left out.
5. The description of the feature for the agent still told of the long list with its buttons. It now says what the change does. The reader read the new sentences against the code and gave the words for two things that were missing: the one general line after a quiet week, and one line for each open service when none is named.
6. Identity read the finished version again and found two real faults. A no given while the offer was still being chosen did not stop it. And services seen in the full list could come back as news a week later. Both are repaired with six new cases, and Identity read that difference and passed it. Beside them two moments of the same kind were closed: a service looked up while the offer was being chosen, and a general line that had failed and would have come after the full list.
7. A joined run then found that the new model call did not say what a failure means, as our rule for such calls asks. One comment line now says it, in Identity's words. The program itself is unchanged, and all fast rule tests ran on the new version.
8. A limit the first reader named: if one engine gives no answer in time and the next one refuses, this can read as "nothing fits" until the next new message.
9. All four pictures were **opened by the builder**, not by the readers. They show the end of the page of an invented service. Before, the PIN field stands alone. After, one sentence under it says which PIN it is and how to get it. Nothing is cut off at either width.
- Before: upgrades/side-effects/shots/first-offers-that-fit-the-person/before-pin-390.png
- After: upgrades/side-effects/shots/first-offers-that-fit-the-person/after-pin-390.png
- Before: upgrades/side-effects/shots/first-offers-that-fit-the-person/before-pin-1280.png
- After: upgrades/side-effects/shots/first-offers-that-fit-the-person/after-pin-1280.png

Tier 1. Runtime file: src/recommended/offerChoice.ts (new), src/recommended/offerList.ts, src/recommended/RecommendedServicesLedger.ts, src/recommended/confirmStats.ts, src/server/recommendedServiceRoutes.ts, src/server/appServiceOffers.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/core/componentCategories.ts, two coverage lists in src/data, src/data/awareness/first-service-offers.md, dashboard-pair/service-yes.js, docs/specs/recommended-services.md, docs/LLM-ROUTING-REGISTRY.md. Test file: tests/e2e/mobile-telegram-free-alive.test.ts, tests/integration/recommended-services-offers.test.ts, tests/integration/recommended-services-reoffers.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/provenance-coverage-ratchet.test.ts, tests/unit/recommended-services-offer-choice.test.ts, tests/unit/recommended-services-offers.test.ts, tests/unit/recommended-services-wiring.test.ts, tests/unit/sec135-service-yes-page.test.ts.

- **Harm removed.** A new person who had just seen the first result got one long list of outside services. It named what each one gives, what leaves the computer, its cost and the backup, for all of them at once, although nothing in the conversation had asked for them. Nobody reads that on a phone, and a yes given to get rid of it is not a choice.
- **Smallest change.** At most three lines, one for each service that something in the person's own messages asks for. The details come when the person names one. If nothing fits, nothing is sent. The page of a service gets one sentence about its PIN.
- **Left out on purpose.** The page where a person says yes or no, apart from one sentence about the PIN, the rule that a no stays a no, and the offers after a real problem stay as they are. Services somebody has already answered are not touched.
- **Over-block and under-block.** Over-block: a service that would have helped is not offered while nothing the person wrote asks for it; "show all" always names it. Under-block: the small model can choose a service that does not fit; that costs one line, never a yes.
- **Failure.** A timeout, a refusal, an unusable answer or a service that is not open gives no offer. A failed look does not count as "nothing fitted". A failed write in the ledger is reported and does not claim that nothing was sent. A general line that never arrived is given up once the person has answered, opened a service or seen the full list.
- **Does the server wait?** No answer to a person waits for it. The look runs beside the conversation, only after a new message of the owner, and at most once an hour.
- **Layer and authority.** No new authority. The choice only decides which line is shown. The yes stays with the owner on the existing page, with the existing check. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that owns the conversation looks and sends. What was offered lies in the ledger that is already shared between the machines.
- **External surfaces.** The first offer in Telegram or the app, the details on request, and one sentence about the PIN on the page of a service.
- **Rollback.** Revert the commit. The new fields in the ledger are ignored by the older version.
- LIVE: on with the installation.

### Seen before

- **Searched:** the store of offers, both ways an offer leaves the server, the app's list, the page of a service, and open pull requests.
- **Found:** the first list and the app's list each chose by themselves; both now ask one function.
- **Reused:** the ledger that sends each offer once, the existing page for the yes, the existing removal of secrets and the agent's own subscription.
- **Not a repeat:** no earlier change chose by what the person wrote.
- **Honest limit:** if one engine gives no answer in time and the next one refuses, that can be read as "nothing fits". The same messages are then looked at again only after the next new message.

### Constitution check

One completed run on the record on 29 December 2026 at 18:08 Pacific, 113 standards, nine possible points, all answered here:

- **At most three lines (Judgment Within Floors):** kept, with a harm that was really seen: on 29 December 2026 a new person got nine services in one message, unasked. What fits is a judgment, and three is only the limit of one message. A fourth wish is not lost: "show all" stands in the same message, and the agent shows any service the person names at once.
- **At most one look an hour (Judgment Within Floors):** no wish is lost by it. A message written within the hour stays unread and is looked at when the hour is over, without a new message. It limits only what the agent offers unasked. A person who asks directly gets the details from the agent at once.
- **Twenty messages (Never Silently Cut the Data a Decision Depends On):** this is a limit of privacy, not of size: the reader of private messages gets no more than it needs. Because at most one list goes out in a week, a wish that is older than the newest twenty can be missed; asking the agent for it always works. One message longer than 4,000 characters is left out whole and never cut in the middle; then nothing is offered.
- **Only the person's own words are read (Intelligence Infers, Keywords Only Guard):** right, and wanted: nothing the agent wrote may count as a wish of the person. A "yes" to something the agent described is handled by the agent in the conversation, which shows the details.
- **An engine that always keeps a record (Framework-Agnostic, and One Provider Is Enough; two points):** kept. Private messages are not handed to an engine that stores them. Such an agent loses only the unasked line. The general line after a week, the details, "show all", the page and the setup work the same there.
- **No record of the question (Decision Provenance & Outcome Review):** the call is declared as one that keeps no record, for the same reason. What was chosen and shown, and what the person answered, is in the ledger. Why something was not chosen cannot be looked up later.
- **No answer in time, then a refusal (A Refusal Stays a Refusal):** named as a limit. It is not written down anywhere as "nothing fits", and no service is marked. The only effect is that the next look waits for the next message.
- **Seen by a person (Live-User-Channel Proof Before Done):** right, and it is said: after the installation the walk of 29 December is repeated on a throwaway agent with an invented person. Until then nobody calls it seen.

### Framework generality

The choice runs through the shared model interface, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli. An engine that cannot promise to keep no record is not asked, and its agent sends no offers beyond the one general line.

## Member: A message a session refused may come again

### Three questions

1. **Harm removed, and how often:** a session can refuse a message before anything is typed, for example while the server shuts down. The server had already noted the message as delivered, for ten minutes. When the same message came again it was held back as a repeat and answered as delivered. The session never saw it. This was shown in a test; no such case is known from daily use, so there is no count.
2. **Smallest change:** when a session has refused a message for certain before typing, the note is taken out again, and the same message may come once more. Six lines in one file.
3. **Left out on purpose:** a send whose outcome nobody knows: there the note stays, because a repeat could reach the session twice. The two ways of refusing that do not say for certain that nothing was typed also stay as they are.

### What is known and what is inferred

- Known: when the line of messages that wait for a session is full, the refusal does not say for certain that nothing was typed. Then the message stays noted for ten minutes, as today. The same holds for a session that is closed to typing at the last moment, and for the first text of a session that is held back by its own check.
- Known: a message with the tag of another conversation is refused every time. That is as before.
- Known: nothing sends a refused message again by itself because of this change. It only lets a repeat through that comes anyway.

### What changes

- `src/core/SessionManager.ts`: in `injectTelegramMessage` the note about the delivery is taken out after a certain refusal; the mark of an older refusal is cleared before each send.
- Four cases in `tests/unit/session-telegram-inject.test.ts`.

### 1. Over-block

None: nothing is refused that was allowed before.

### 2. Under-block

A refusal that is not certain still holds the repeat back for ten minutes, as today.

### 3. Level-of-abstraction fit

At the one place through which every Telegram message reaches a session.

### 4. Signal vs authority compliance

No permission is touched. The change decides nothing about who may write; it only corrects a note about a message that did not arrive.

### 4b. Judgment-point check

No judgment is made. The refusal itself says whether anything was typed.

### 5. Interactions

The rule that one message reaches a session at most once stays. A message that arrived, or may have arrived, is still held back when it comes again. The notice that a message could not be delivered comes as before.

### 6. External surfaces

None. Nothing new is sent to anybody.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

A message that is sent again arrives, instead of vanishing with the word delivered.

### Self-action
unbounded-self-action: none; it sends nothing by itself and starts no repeat. It only stops holding back a repeat that somebody else makes.

### Simplest robust route
simplestRobustRoute: Required outcome: a refused message can still arrive. Failure prevented: a lost message that the record calls delivered. Ruled out: writing the note only after the send, because two sends of one message at the same time could then both be typed. Guard: cases for one refusal, two refusals, a typed message without confirmation, and two sessions.

### 7. Multi-machine posture
machine-local BY DESIGN: The note says what was typed into one session. A session runs on one machine, and only that machine can type into it. So each machine keeps the note for the sessions it runs, in memory only, as before. A message handed to another machine is noted there.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored. The note is kept in memory for ten minutes and ends with the server.

### Seen before

- **Searched:** the notes about delivered Telegram messages and the refusals of a session; the landed changes with the words refused, repeat and delivered from October to December 2026
- **Found:** the note itself, made because one message once reached a session five times; the mark that says a refusal came before any typing; and the change of 17 November 2026 that places a refused message again when the server starts
- **Differs:** those kept a message from arriving twice, or gave it a second try. None looked at the note that a refused message leaves behind

### Constitution check

One run of the check was completed on 30 December 2026 at 02:20 against all 113 standards. It made three remarks. The program was not changed.
(1) The ten minutes are a fixed time without a reason. ANSWER: this change does not set them. They were there before and hold back a message that has arrived. The change only takes away cases in which they held back a message that had not arrived.
(2) The fix is called good although the second reader ran no tests. ANSWER: the reader read the code; the tests ran separately and stand under Verification. Without the change the three planned cases fail on that day's main branch, and with it they pass. The text that was checked did not have those results in it yet.
(3) The note stays on one machine and the paper does not say why. ANSWER: right, the reason was missing and now stands in the paragraph on several machines. The note says what was typed into one session. A session runs on one machine, and only that machine can type into it.

### Second-pass review

**Reviewer:** Machine Stewardship (non-author) read the code on 29 December 2026 against that day's main branch, with every caller and every way of refusing beside it: PASS. The reader named the refusals that do not say for certain that nothing was typed; they stay as they were and stand under the known points. Nobody needs the older mark that is now cleared before a send. The reader ran no tests.
