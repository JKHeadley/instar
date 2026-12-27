# Side-Effects Review — Group: pairing asks what is replaced, Plans names what is in the way, requests are counted right

**Version / slug:** `group-named-replacement-honest-plans-right-counts`

**Change class:** correction — corrects: observed: on 20 November 2026 a rebuilt computer had joined its agent under a new identity, and two other machines kept the old identity for eight hours and held every message for it; on 27 December 2026 the page Plans said "50 in the way" and listed pieces of sent messages, while the only two real entries were not on it; on 26 December 2026 the request check recorded an empty Needs-you list as filled and a filled Work Board as empty, and gave this as the reason for judgments — surface: pairing a machine and the list of machines that the leader passes on and the page Plans and the list of what needs the owner and the reads of the request check

1. **Harm, one per member:** (1) On 20 November 2026 a rebuilt computer had joined its agent again with a new identity. Nothing at pairing asked whether it took the place of the old one, and two other machines held every message for the old identity for eight hours. Also, a machine paired with one that does not lead stayed unknown to all the others. The eight hours were seen once. (2) A watcher adds an entry to the list "In the way" of the page Plans whenever a message sounds as if something was put off. On 27 December 2026 the list said 50, which was only the size of one read, and showed pieces of sent messages; the two real entries were older and not on the page. The list of what needs the owner reads the same answer, so a request for access could stay hidden in the same way. (3) The request check counted every list on one of our pages as entries. On 26 December 2026 it reported the Needs-you list as filled although it was empty, because it counted the sources, and the Work Board as empty although cards stood on it. At least two recorded judgments said so in their reason, and others rested on such a count.
2. **Smallest change:** (1) One question in the existing pairing command, one answer kept with the code, and two small additions to messages that go round already. Removing a machine uses the step that exists. LIVE: on with the installation. (2) One choice more in the function that lists the entries, made before it counts and cuts, and one closed section on the page. Nothing is written, closed or put away. LIVE: on with the installation. (3) Each of the three pages names the one list that holds its entries, and only that one is read. A page without its list counts as not read, and a page that is cut short says "at least". The guessing it replaces is gone. LIVE: on with the installation.
3. **Left out:** (1) Removing a machine by hand works as before, on one machine. An old machine that nobody names at pairing stays listed. Taking a removed machine back still needs a new pairing with new keys. (2) The watcher and what it adds, every stored entry, the steps by which an entry is worked on, the answer without the new choice, and the older dashboard are the same. (3) How the judge decides does not change. Judgments made on a wrong count are not corrected by hand; the daily check makes them again.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The answer of the owner at pairing removes the old machine, also on the machines that hear the leader | group-named-replacement-honest-plans-right-counts.md | upgrades/side-effects/named-replacement-honest-plans-right-counts.eli16.md |
| Automatic flags on messages are one closed line with their true number | group-named-replacement-honest-plans-right-counts.md | upgrades/side-effects/named-replacement-honest-plans-right-counts.eli16.md |
| Each of three pages names the one list that holds its entries, and only that one is counted | group-named-replacement-honest-plans-right-counts.md | upgrades/side-effects/named-replacement-honest-plans-right-counts.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one names the machine that is replaced when a new one joins, one makes a page name what is really in the way, and one makes the request check count only real entries, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the pairing a revert does. For the page Plans a revert does. For the request check a revert does.

## Side-effects questions

1. **Over-block:** After --replaces an id that is unknown, already removed or this machine itself is refused in plain words before a code is made. Nothing is refused by the page Plans. When a page leaves out something that waits for the owner, a request that names this page can not be called finished in that check; it is checked again the next day.
2. **Under-block:** A machine that was away keeps the old one if the lead has moved before it is back; the entry can be removed there by hand. A real problem that only the watcher noticed is one tap further away; the page shows at most 500 of the worked entries, the last changed first. When only older finished cards are left out of the board, a request about one of them could be judged without seeing it; the judge reads "at least".
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The list of the leader could only add a machine elsewhere and can now also remove one; that needs the answer of the owner at pairing, the signed message of the leader, and exactly the old key and pairing. In doubt nothing is removed. The page Plans only reads. The judge of requests decides as before, from one read that is now right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The guide src/data/awareness/machine-replacement.md tells agents to ask the owner first. A removed machine is not brought back by a list of the leader, and a replaced one is not learned again with its old key. The list of what needs the owner asks for the worked entries only, and a request for access always is one of them. The first request check after the installation sees changed counts, so it may judge a request that names one of these pages again, once.
6. **External surfaces:** The command instar pair takes --replaces, the answer of POST /api/pair has one new field and an entry of the machine list two; The answer of GET /blockers takes one more choice, view, with worked or untouched; any other value gives the whole list as before.
7. **Multi-machine posture:** The leader passes a replacement on; a machine on an earlier version ignores it and keeps the old machine as before. Every machine keeps its own entries, and the page Plans shows those of the machine it is opened on, as before. The machine that leads reads its own three pages, as before.
8. **Rollback cost:** revert the commit, or one member's files. The two new fields in the machine list are ignored; a machine that was removed stays removed until it is paired again. The page Plans shows the mixed list again; nothing is stored in a new form. The request check guesses the entries by their form again.

## Framework generality

Pairing and the list of machines belong to the server and are the same for every engine. The page Plans is the same for every engine. The request record is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The pairing: without the change, with the new tests, 58 of 71 cases of five test files pass and exactly the thirteen new ones fail; with it, joined with main, all 2350 cases of the 178 named files pass (1564 unit, 550 integration, 236 end to end), 2 more are switched off in main itself.
- The page Plans: joined with main, all 2065 cases of the 81 named files pass, taken over two runs (1801 unit, 194 integration, 70 end to end), none skipped; without the change exactly the four new cases fail. In the first run one new case failed because it looked at a hidden button of the shared list; only that test line changed. The page was opened with made-up entries at 390 and 1280 pixels.
- The request check: joined with main, 1871 cases pass (1560 unit in 70 files, 102 integration in 7 files, 209 end to end in 26 files), 1 more runs only with a real Windows computer and is skipped on main too; without the change exactly the four planned cases fail.

## 6b. Operator-surface quality

No page changes with the pairing. The page Plans keeps its layout and gets one closed line, "Possible blockers"; a flag is named by its conversation and called unconfirmed. Agent proposes, operator approves: no answer of the owner is asked or taken here. No page changes with the request check.

## 6c. Delight the user

"In the way" is a short, true list again, and the guesses wait behind one tap.

The pictures come from a real browser with invented content.

The page Plans. Phone:

Before: upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/before-390.png
After: upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/after-390.png

The page Plans. Computer:

Before: upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/before-1280.png
After: upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/after-1280.png

Also new, each on phone and computer: the closed line tapped open (upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/opened-390.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/opened-1280.png) and one flag opened (upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/sheet-390.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/sheet-1280.png).

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The pairing adds no message of its own; a replacement is followed once by each receiver. The page Plans reads the flags only after a tap. The request check runs as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** An earlier change let the leader pass newcomers on, never that one was replaced. Both readers asked without a limit and got the newest fifty of all entries, mixed; now the server tells the two kinds apart first. One function guessed the entries of any page by their form; it is gone.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the pairing; one run for the page Plans; one run for the request check), every run completed; every point is answered in the member's record: three possible points for the pairing, all answered in the record, three points for the page Plans, all answered in the record, two points for the request check, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/before-390.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/after-390.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/opened-390.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/sheet-390.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/before-1280.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/after-1280.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/opened-1280.png, upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/sheet-1280.png. Before: "50 in the way" and a long list of pieces of messages. After: "2 in the way" with the two worked entries, then one closed line "Possible blockers" with its number. Tapped open, each flag names its conversation and says "Flagged automatically, Unconfirmed"; one opened flag shows the message, and the recorded command stands only under "More context". Nothing is cut off or overlaps at either width.

## Member: Pairing asks whether the new machine replaces an old one

- **Harm:** on 20 November 2026 a rebuilt computer had joined its agent again with a new identity. Nothing at pairing asked whether it took the place of the old one. Two other machines kept the old identity as a living machine for eight hours and held every message for it. Also, a machine paired with one that does not lead stayed unknown to all the others.
- **Smallest change:** one question in the existing pairing command, one answer kept with the code, and two small additions to messages that go round already. Removing a machine uses the step that exists. No new route, no new message, no new switch.
- **Left out on purpose:** removing a machine by hand works as before, on one machine. An old machine that nobody names at pairing stays listed. Taking a removed machine back still needs a new pairing with new keys.

### Summary of the change

The old machine is kept with the pairing code: its id, its key, the time and whether this machine led when the owner was told what would happen. /api/pair removes it after the new machine is stored. The list that the leader sends carries the replacement with the old key and the time; each receiver acts once. The lease question of a member carries the machines it paired itself; only the leader reads them.

### Decision-point inventory

One, by fixed rules: whether a received replacement means exactly the old pairing this machine knows. In doubt the old machine stays. No model is asked; whether to replace is the answer of the owner.

### 1. Over-block

With --replaces an id that is unknown, already removed or this machine itself is refused in plain words before a code is made.

### 2. Under-block

A machine that was paired again while it still ran an earlier version has no date for that; there only the key protects it from an older decision.

### 3. Level-of-abstraction fit

Simplest sound route: the pairing step for the decision, and the machine list for following it.

### Framework generality

Pairing and the list of machines belong to the server. They are the same for sessions of claude-code, codex-cli, gemini-cli or another framework. The short text for agents reaches the instruction files of all of them.

### 4. Signal and authority

One thing widens, by fixed rules: until now the list of the leader could only add a machine elsewhere, now it can also remove one. It needs the answer of the owner at pairing, the signed message of the machine that leads, and exactly the old key and pairing; in doubt nothing is removed. A machine that does not lead can only introduce a machine it paired itself. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Learning machines from the leader still only adds. A removed machine is not brought back by a list, and a replaced one is not learned again with its old key. The check of who leads is the one that exists.

### 6. External surfaces

One option of the command `instar pair`, one new field in the answer of POST /api/pair, two new fields in an entry of the machine list and one short text for agents. No page, no route, no setting.

### 7. Multi-machine posture

It is about several machines of one agent. With one machine there is nothing to ask. The leader passes the replacement on; a machine on an earlier version ignores it and keeps the old machine as before.

### 8. Rollback cost

Revert the commit. The two new fields in the machine list are ignored then. A machine that was removed stays removed until it is paired again.

### Conclusion

A computer that takes the place of an old one is named once at pairing, and the old one no longer holds messages back on the machines that hear the leader. Two made-up servers with real keys over real HTTP: a replacement decided on the leader removes the old machine on the other one with the next message, and a newcomer paired with the other one is known to the leader after its next question. Thirteen checks fail without the change.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A replacement is followed once per receiver and kept in the entry of the new machine. The number of messages does not grow; one of them carries up to 64 public entries.

### Evidence pointers

tests/unit/machine-remove-names-learned.test.ts, tests/unit/HttpLeaseTransport-mesh.test.ts, tests/integration/pool-noninteractive-pairing.test.ts, tests/integration/mesh-endpoint-propagation.test.ts, tests/e2e/pair-fresh-agent-identity-alive.test.ts. Two made-up servers with real keys over real HTTP: a replacement decided on the leader removes the old machine on the other one with the next message, and a newcomer paired with the other one is known to the leader after its next question. Thirteen checks fail without the change.

### Seen before

- **Searched:** the pairing command, the pairing route, every place that removes a machine and the two messages that carry the list of machines; landed changes and open pull requests on these files.
- **Found:** an earlier change lets the leader pass newcomers on. It never passed on that one was replaced, and a member could not tell the leader about a newcomer. The step that removes a machine existed.
- **Not a repeat:** no earlier change asked for the old machine at pairing.
- **Honest limit:** the eight hours were seen once.

### Constitution check

One completed run, 113 standards, three possible points, all answered; none led to a change in the code.

- **Can a machine that was away keep the old one after the lead has moved?** Yes, and it is named in this record as not solved. Only the machine where the owner decided passes the replacement on, and only while it leads. Letting others pass it on would let one wrong entry cut off a living machine everywhere. A machine that keeps the old entry is where it was before this change, and the entry can be removed there by hand
- **Is the limit of three seconds for asking who leads supported by anything?** It is the existing limit of that question to the server on the same computer. A slower answer costs nothing that cannot be repeated: the owner reads that the leader is not known, nothing is passed on, and the command can be run again
- **Can a machine be lost because a message carries at most 64 entries?** The limit exists already for the list of the leader and is only used again for the list of a member. A higher number is a change of its own, with a measured reason
- **Which questions are open for the owner?** None. The question at pairing is the owner's own choice each time

### Second-pass review

**Reviewer:** Identity and Security Levels and Ladder Operations, two sessions that did not write the change, read the whole code and the tests on 27 December 2026.

**Verdict:** PASS on the code

1. The first form would have removed a machine that was paired again on purpose. Now a replacement is bound to the old key and to the time of the question, and each receiver follows it once.
2. What the owner is told when the code is made is what happens. Who leads, the old key and the time are taken at that moment; the leader counts only if the running server names it.
3. A missing key never counts as a match. The new machine is paired, the old one stays and the person is told.
4. A member can introduce a machine it paired itself. What it says about a replacement is never read.
5. Named as not solved: if the lead moves before an absent machine is back, that one keeps the old machine until the first one leads again.

Tier 1. Runtime file: src/commands/machine.ts, src/cli.ts, src/server/machineRoutes.ts, src/core/MachineIdentity.ts, src/core/HttpLeaseTransport.ts, src/core/PairingProtocol.ts, src/core/PairingSessionStore.ts, src/core/types.ts, src/data/awareness/machine-replacement.md. Test file: tests/unit/machine-remove-names-learned.test.ts, tests/unit/HttpLeaseTransport-mesh.test.ts, tests/integration/pool-noninteractive-pairing.test.ts, tests/integration/mesh-endpoint-propagation.test.ts, tests/e2e/pair-fresh-agent-identity-alive.test.ts.

- **Harm removed.** On 20 November 2026 a rebuilt computer had joined its agent again with a new identity. Nothing at pairing asked whether it took the place of the old one. Two other machines kept the old identity as a living machine for eight hours and held every message for it. Also, a machine paired with one that does not lead stayed unknown to all the others.
- **Smallest change.** One question in the existing pairing command, one answer kept with the code, and two small additions to messages that go round already. Removing a machine uses the step that exists. No new route, no new message, no new switch.
- **Left out on purpose.** Removing a machine by hand works as before, on one machine. An old machine that nobody names at pairing stays listed. Taking a removed machine back still needs a new pairing with new keys.
- **Over-block and under-block.** Over-block: none; no pairing is refused that worked before, except a wrong id after --replaces. Under-block: an old machine that nobody names stays, as before.
- **Failure.** If the old machine cannot be removed, the pairing still stands and the new machine prints that the old one stays listed. Not solved: only the machine that decided passes it on, and only while it leads. If the lead moves before a machine that was off has come back, that one keeps the old machine until the first one leads again.
- **Does the server wait?** None. Pairing asks the local server once who leads, with a limit of three seconds, and only when there are other machines. Without an answer the leader counts as unknown and nothing is passed on.
- **Layer and authority.** One thing widens, by fixed rules: until now the list of the leader could only add a machine elsewhere, now it can also remove one. It needs the answer of the owner at pairing, the signed message of the machine that leads, and exactly the old key and pairing; in doubt nothing is removed. A machine that does not lead can only introduce a machine it paired itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** It is about several machines of one agent. With one machine there is nothing to ask. The leader passes the replacement on; a machine on an earlier version ignores it and keeps the old machine as before.
- **External surfaces.** One option of the command `instar pair`, one new field in the answer of POST /api/pair, two new fields in an entry of the machine list and one short text for agents. No page, no route, no setting.
- **Rollback.** Revert the commit. The two new fields in the machine list are ignored then. A machine that was removed stays removed until it is paired again.
- LIVE: on with the installation.

### Seen before

- **Searched:** the pairing command, the pairing route, every place that removes a machine and the two messages that carry the list of machines; landed changes and open pull requests on these files.
- **Found:** an earlier change lets the leader pass newcomers on. It never passed on that one was replaced, and a member could not tell the leader about a newcomer. The step that removes a machine existed.
- **Not a repeat:** no earlier change asked for the old machine at pairing.
- **Honest limit:** the eight hours were seen once.

### Constitution check

One completed run, 113 standards, three possible points, all answered; none led to a change in the code.

- **Can a machine that was away keep the old one after the lead has moved?** Yes, and it is named in this record as not solved. Only the machine where the owner decided passes the replacement on, and only while it leads. Letting others pass it on would let one wrong entry cut off a living machine everywhere. A machine that keeps the old entry is where it was before this change, and the entry can be removed there by hand
- **Is the limit of three seconds for asking who leads supported by anything?** It is the existing limit of that question to the server on the same computer. A slower answer costs nothing that cannot be repeated: the owner reads that the leader is not known, nothing is passed on, and the command can be run again
- **Can a machine be lost because a message carries at most 64 entries?** The limit exists already for the list of the leader and is only used again for the list of a member. A higher number is a change of its own, with a measured reason
- **Which questions are open for the owner?** None. The question at pairing is the owner's own choice each time

### Framework generality

Pairing and the list of machines belong to the server. They are the same for sessions of claude-code, codex-cli, gemini-cli or another framework. The short text for agents reaches the instruction files of all of them.

## Member: The page Plans counts as in the way only what somebody worked on

- **Harm:** the page Plans has a list "In the way". A watcher adds an entry to it whenever a message sounds as if something was put off. On 27 December 2026 the list said 50 and showed pieces of sent messages as the reason. The 50 was only the size of one read: the page asks for the newest entries, and these were all such automatic flags that nobody had looked at. The two real entries, written by hand, were older and not on the page at all. The list of what needs the owner reads the same answer, so a request for access could stay hidden in the same way.
- **Smallest change:** one choice more in the function that lists the entries, made before it counts and cuts, and one closed section on the page. Nothing is written, closed or put away.
- **Left out on purpose:** the watcher and what it adds, every stored entry, the steps by which an entry is worked on, the answer without the new choice, and the older dashboard are the same.

### Summary of the change

BlockerLedger.ts tells untouched flags apart and lists one side; routes.ts passes the choice on; plans-model.js and plans.js show the two sides and lead with the reason; needs-model.js reads the worked side.

### Decision-point inventory

One, by fixed rules: was an entry made by the watcher and never touched. No text is interpreted and no model is asked.

### 1. Over-block

None. A flag that turns out to be real moves to the first list with the first step somebody takes.

### 2. Under-block

A real problem that only the watcher noticed is now one tap further away. It was not findable before either, among all the others.

### 3. Level-of-abstraction fit

Simplest sound route: the function that already lists, sorts and cuts the entries, because only there the total can be true.

### Framework generality

The change is in the server and in the page. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list of what needs the owner reads the same address, so a request for access is found also when many flags are newer. The older dashboard keeps its own read.

### 6. External surfaces

The answer of GET /blockers takes one more choice, view. With view=worked it also says how many untouched ones there are. Any other value is ignored and gives the whole list as before. The page shows at most 500 of the worked ones, the last changed first; an older one behind them would still be missing.

### 6b. Operator-surface quality

The list leads with what somebody wrote down as the reason. No number of a record, no route and no setting is on the page; the recorded command stands only under "More context". Agent proposes, operator approves: the page proposes nothing and asks for no decision here.

### 6c. Delight the user

A person sees at one look what is really in the way, and is not frightened by a number that means nothing.

1. Clear visual hierarchy: the real entries first and open; the unconfirmed ones as one closed line with their count.
2. One obvious next action: a tap on the line opens the flags, and "Show 50 more" goes on.
3. Calm spacing and type: the section, the rows and the sheet that the page already uses.
4. No internal ids or raw formatting: a conversation is called by its name, and the message is shown without the command around it.
5. On a phone the heading fits in one line and the page does not grow wider than the screen.

The page Plans. Phone

- Before: upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/before-390.png

![Before: The page Plans. Phone](shots/plans-name-what-is-really-in-the-way/before-390.png)

- After: upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/after-390.png

![After: The page Plans. Phone](shots/plans-name-what-is-really-in-the-way/after-390.png)

The page Plans. Computer

- Before: upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/before-1280.png

![Before: The page Plans. Computer](shots/plans-name-what-is-really-in-the-way/before-1280.png)

- After: upgrades/side-effects/shots/plans-name-what-is-really-in-the-way/after-1280.png

![After: The page Plans. Computer](shots/plans-name-what-is-really-in-the-way/after-1280.png)

![New version: Possible blockers, opened. Phone](shots/plans-name-what-is-really-in-the-way/opened-390.png)

![New version: Possible blockers, opened. Computer](shots/plans-name-what-is-really-in-the-way/opened-1280.png)

![New version: One flag, opened. Phone](shots/plans-name-what-is-really-in-the-way/sheet-390.png)

![New version: One flag, opened. Computer](shots/plans-name-what-is-really-in-the-way/sheet-1280.png)

### 7. Multi-machine posture

Every machine keeps its own entries, and the page shows those of the machine it is opened on, as before. The page and the server are installed together; an older server ignores the new choice and gives the mixed list as today.

### 8. Rollback cost

Revert the commit. Nothing is saved in a new form.

### Conclusion

The page names what is really in the way, and says honestly how much is only a guess. A test puts one entry written by hand and 61 automatic flags into the real store and works on one flag: the first list then holds exactly the two, whatever is newer, and the second gives the other sixty in two reads. The page was opened with made-up entries at 390 and 1280 pixels: "50 in the way" became "2 in the way", and the flags are one closed line with their true number. One tap reads fifty, the next tap the rest.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer is added. The second read happens only after a tap.

### Evidence pointers

tests/integration/blocker-ledger-routes.test.ts, tests/unit/console-plans.test.ts, tests/unit/console-plans-older.test.ts. A test puts one entry written by hand and 61 automatic flags into the real store and works on one flag: the first list then holds exactly the two, whatever is newer, and the second gives the other sixty in two reads. The page was opened with made-up entries at 390 and 1280 pixels: "50 in the way" became "2 in the way", and the flags are one closed line with their true number. One tap reads fifty, the next tap the rest.

### Seen before

- **Searched:** every reader of these entries on the page, in the list of what needs the owner and on the server, and the open pull requests for the same files.
- **Found:** both readers ask without a limit and get the newest fifty of all entries, mixed.
- **Not a repeat:** another change under way makes the watcher add fewer entries; this one makes the page honest about those that are there.

### Constitution check

One completed run, 113 standards, three possible points, all answered; none led to a change in the code.

- **The limit of 500 entries can hide an older request for access.** 500 is the most the server gives in one read, before this change as well; it is not a new limit. Until now the page asked for no number and got fifty of all entries, automatic flags included, which is how real ones were lost. Now it gets up to 500 of the worked ones alone, the last changed first. An older request behind 500 later changed entries would still be missing. That is a known remainder and stands in the text of the change
- **A recorded step is no proof of a real blocker, and an untouched flag can be a real one.** Both are true, and the page claims neither. The split only says whether anybody has looked. Untouched flags are not removed or closed: the page shows their true number and a tap reads them, with the words "Flagged automatically, Unconfirmed". An untouched flag never counted as waiting on the owner before either; only a request for access does, and that is a step, so it is always in the first list
- **Entries stay on the machine that wrote them.** That is so today and is not changed here. The text says that the page shows the entries of the machine it is opened on. Joining the lists of several machines needs a rule for the same blocker seen twice and is a change of its own

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole program and the tests on 27 December 2026. Dashboard Makeover, also not the author, looked at the page on 27 December 2026.

**Verdict:** PASS on the page and on the code

1. Dashboard Makeover asked for another heading, clearer words for the unconfirmed flags, and the message instead of the command in the opened sheet. All was taken over and looked at again.
2. **Pictures reviewed (c2-possible):** before-390.png, after-390.png, opened-390.png, sheet-390.png, before-1280.png, after-1280.png, opened-1280.png, sheet-1280.png; opened by the reviewer Dashboard Makeover on 27 December 2026. Only made-up data; nothing is cut off.
3. "Untouched" is decided rightly: a new entry has exactly one line of history, and every step or reopening adds one, which takes it out of the closed line.
4. The old page read the newest fifty of all entries and could miss exactly the worked ones. That is a harm of its own and stands in the text of the change.
5. Asked for before the test row and taken over: when a later read fails, the line now stands in front of the button and says to try again. Before, it told people to close and open the line, which reads nothing once rows are there.
6. Not in one run with another change of the same page, its model, the list of needs or the routes without a join check.

Tier 1. Runtime file: src/monitoring/BlockerLedger.ts, src/server/routes.ts, dashboard/console/plans-model.js, dashboard/console/plans.js, dashboard/console/needs-model.js. Test file: tests/integration/blocker-ledger-routes.test.ts, tests/unit/console-plans.test.ts, tests/unit/console-plans-older.test.ts.

- **Harm removed.** The page Plans has a list "In the way". A watcher adds an entry to it whenever a message sounds as if something was put off. On 27 December 2026 the list said 50 and showed pieces of sent messages as the reason. The 50 was only the size of one read: the page asks for the newest entries, and these were all such automatic flags that nobody had looked at. The two real entries, written by hand, were older and not on the page at all. The list of what needs the owner reads the same answer, so a request for access could stay hidden in the same way.
- **Smallest change.** One choice more in the function that lists the entries, made before it counts and cuts, and one closed section on the page. Nothing is written, closed or put away.
- **Left out on purpose.** The watcher and what it adds, every stored entry, the steps by which an entry is worked on, the answer without the new choice, and the older dashboard are the same.
- **Over-block and under-block.** Over-block: none; nothing is refused. Under-block: none.
- **Failure.** If the first read behind the closed line fails, the line says so and can be opened again. If a later one fails, the rows stay, and the line above the button says to try again. The rest of the page does not depend on it.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine keeps its own entries, and the page shows those of the machine it is opened on, as before. The page and the server are installed together; an older server ignores the new choice and gives the mixed list as today.
- **External surfaces.** The answer of GET /blockers takes one more choice, view. With view=worked it also says how many untouched ones there are. Any other value is ignored and gives the whole list as before. The page shows at most 500 of the worked ones, the last changed first; an older one behind them would still be missing.
- **Rollback.** Revert the commit. Nothing is saved in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** every reader of these entries on the page, in the list of what needs the owner and on the server, and the open pull requests for the same files.
- **Found:** both readers ask without a limit and get the newest fifty of all entries, mixed.
- **Not a repeat:** another change under way makes the watcher add fewer entries; this one makes the page honest about those that are there.

### Constitution check

One completed run, 113 standards, three possible points, all answered; none led to a change in the code.

- **The limit of 500 entries can hide an older request for access.** 500 is the most the server gives in one read, before this change as well; it is not a new limit. Until now the page asked for no number and got fifty of all entries, automatic flags included, which is how real ones were lost. Now it gets up to 500 of the worked ones alone, the last changed first. An older request behind 500 later changed entries would still be missing. That is a known remainder and stands in the text of the change
- **A recorded step is no proof of a real blocker, and an untouched flag can be a real one.** Both are true, and the page claims neither. The split only says whether anybody has looked. Untouched flags are not removed or closed: the page shows their true number and a tap reads them, with the words "Flagged automatically, Unconfirmed". An untouched flag never counted as waiting on the owner before either; only a request for access does, and that is a step, so it is always in the first list
- **Entries stay on the machine that wrote them.** That is so today and is not changed here. The text says that the page shows the entries of the machine it is opened on. Joining the lists of several machines needs a rule for the same blocker seen twice and is a change of its own

### Framework generality

The change is in the server and in the page. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: The request check counts what is on a page

- **Harm:** The request check counts every list on one of our pages as entries. On 26 December 2026 it reported the Needs-you list as filled although it was empty, because it counted the list's sources, and the Work Board as empty although cards stood on it. At least two recorded judgments said so in their reason, and others rested on such a count.
- **Smallest change:** Each of the three pages now names the one list that holds its entries, and only that one is read. A page without its list counts as not read, never as empty. A page that is cut short says "at least". The guessing it replaces is gone.
- **Left out on purpose:** No new page, setting, route or migration, and no change to how the judge decides. Judgments made on a wrong count are not corrected by hand; the daily check makes them again.

### Summary of the change

SURFACE_ALLOWLIST names for each page the list of its entries. IntentReads.surface counts that list, returns "not measured" when it is missing, and "at least" when the page says that it is cut. extractItems is removed.

### Decision-point inventory

One. Did the page leave out something that waits for the owner? Then the read is not complete, and the existing floor keeps the request from being called finished.

### 1. Over-block

Nothing is refused that was allowed before, with one exception: when a page leaves out something that waits for the owner, a request that names this page can not be called finished in that check. It is checked again the next day.

### 2. Under-block

When only older finished cards are left out of the board, a request may still be called finished. A request about one of those older cards could be judged without seeing it; the judge reads "at least" and decides.

### 3. Level-of-abstraction fit

Simplest sound route: the table that already lists the pages also says where their entries are. A second guess by form would break again with the next new list on a page.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The judge decides by meaning, from reads the server made. This change only makes one of those reads right. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is added. The one that exists gets a right count instead of a wrong one.

### 5. Interactions

If a page does not answer, or its list is missing, the read is not measured and the request can not be called finished in that check. The first check after the installation sees changed counts, so it may judge a request that names one of these pages again, once.

### 6. External surfaces

None. The titles of entries were shown to the judge before; the names of sources no longer are.

### 6b. Operator-surface quality

No page or form is touched.

### 7. Multi-machine posture

The computer that holds the lead reads its own pages, as before. Needs-you says itself which sources on other computers it could not ask, and that stays.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

The check counts the entries of the three pages it knows, and says when it saw none or only a part. The unit tests give the reader the shape of the real pages: only the entries are counted, a page without its list is not measured, and a page that is cut short gives a minimum. Two end-to-end tests ask the real server: one reads the Needs-you list and the projects, the other finds a real card on the Work Board. They fail if a page no longer carries its list.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added. The same check runs as often as before.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts, tests/e2e/work-board-alive.test.ts. The unit tests give the reader the shape of the real pages: only the entries are counted, a page without its list is not measured, and a page that is cut short gives a minimum. Two end-to-end tests ask the real server: one reads the Needs-you list and the projects, the other finds a real card on the Work Board. They fail if a page no longer carries its list.

### Seen before

- **Searched:** the check of requests, the three pages it reads, and the changes in work on the same files.
- **Found:** one function guessed the entries of any page by their form. Nobody else used it.
- **Changed:** the existing read. The guessing function is gone, and each page names its list where the page was already listed.

### Constitution check

One completed run, two points. They ask for opposite things, and the line between them is answered here. The code stays.

- **Never silently cut the data (older finished cards are left out, and a request may still be called finished):** the cut is not silent. The judge reads "at least" and decides on that. If every left-out card kept a request open, a board with many finished cards would keep every request about it open for good, because that page never becomes short again.
- **Judgment within floors (left-out waiting entries keep a request open, even when it is about a visible card):** the existing floor already does this when a page could not be read whole. An entry that waits for the owner is just what such a request is mostly about. The cost is one more check the next day; the other way, a request could be called finished while its card still waits.

### Second-pass review

**Reviewer:** No Security Stalls

Another session, which wrote none of this change, read the code on 26 December 2026 beside the three pages. Its first answer was "not yet": the Work Board is cut short too and says so in its columns, and projects carry another kind of identifier. Both are repaired and have a case. It had asked that every left-out card keeps a request open. The author showed that a board with many finished cards would then never let a request about it be finished; the reader looked for a request closed wrongly by the narrower rule and found none that is likely. Second answer: code pass. On 27 December it read two changed end-to-end tests: the first had asked a server on which the Work Board is off. The board is now read where a real card stands. Third answer: pass, the source unchanged.

Tier 1. Runtime files: src/intentAlignment/IntentReads.ts. Test file: tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts, tests/e2e/work-board-alive.test.ts.

- **Harm removed.** The request check counts every list on one of our pages as entries. On 26 December 2026 it reported the Needs-you list as filled although it was empty, because it counted the list's sources, and the Work Board as empty although cards stood on it. At least two recorded judgments said so in their reason, and others rested on such a count.
- **Smallest change.** Each of the three pages now names the one list that holds its entries, and only that one is read. A page without its list counts as not read, never as empty. A page that is cut short says "at least". The guessing it replaces is gone.
- **Left out on purpose.** No new page, setting, route or migration, and no change to how the judge decides. Judgments made on a wrong count are not corrected by hand; the daily check makes them again.
- **Over-block.** Nothing is refused that was allowed before, with one exception: when a page leaves out something that waits for the owner, a request that names this page can not be called finished in that check. It is checked again the next day.
- **Under-block.** When only older finished cards are left out of the board, a request may still be called finished. A request about one of those older cards could be judged without seeing it; the judge reads "at least" and decides.
- **Failure.** If a page does not answer, or its list is missing, the read is not measured and the request can not be called finished in that check.
- **Does the server wait?** No. The same three pages are read as before, no more often.
- **Layer and authority.** The judge decides by meaning, from reads the server made. This change only makes one of those reads right. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that holds the lead reads its own pages, as before. Needs-you says itself which sources on other computers it could not ask, and that stays.
- **External surfaces.** None. The titles of entries were shown to the judge before; the names of sources no longer are.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the check of requests, the three pages it reads, and the changes in work on the same files.
- **Found:** one function guessed the entries of any page by their form. Nobody else used it.
- **Changed:** the existing read. The guessing function is gone, and each page names its list where the page was already listed.

### Constitution check

One completed run, two points. They ask for opposite things, and the line between them is answered here. The code stays.

- **Never silently cut the data (older finished cards are left out, and a request may still be called finished):** the cut is not silent. The judge reads "at least" and decides on that. If every left-out card kept a request open, a board with many finished cards would keep every request about it open for good, because that page never becomes short again.
- **Judgment within floors (left-out waiting entries keep a request open, even when it is about a visible card):** the existing floor already does this when a page could not be read whole. An entry that waits for the owner is just what such a request is mostly about. The cost is one more check the next day; the other way, a request could be called finished while its card still waits.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.
