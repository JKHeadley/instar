# Side-Effects Review — Group: three lookups use an index, setup finds a port on a busy machine

**Version / slug:** `group-lookups-by-index-and-a-port-on-a-busy-machine`

**Change class:** correction — corrects: observed: the agent server stood still while it read whole tables for three lookups, and the setup of an agent on a busy machine found no free port — surface: the agent server, the usage and maturation records, and the setup of an agent

1. **Harm, one per member:** (1) One lookup, asked every 30 seconds for each running Codex session, read and sorted every message of a conversation. It held the server for 102 seconds in six and a half hours, at most 2.2 seconds at a time. Two hourly tidying jobs read every row to find the few that are due. Nobody is answered in that time. (2) Setting up a new agent on a very busy machine could stop with the message that no port is free, although many were. The setup asked a program of the system, and that program stood still.
2. **Smallest change:** (1) The lookup asks for the newest row by its running number, for which an index exists. The two tidying queries get one index each. LIVE: on with the installation. (2) The search for a port asks the addresses of the machine directly, as it did for one of them already, and no longer waits for another program. LIVE: on with the installation.
3. **Left out:** (1) Asking less often, a stored answer in memory, and other slow places of the server. (2) A longer time for the whole search, and the IPv6 addresses of network cards, because those of tunnels never answer.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Three lookups of the agent server use an index and no longer hold the server up | group-lookups-by-index-and-a-port-on-a-busy-machine.md | upgrades/side-effects/lookups-by-index-and-a-port-on-a-busy-machine.eli16.md |
| Setting up a new agent finds a free port also when the machine is very busy | group-lookups-by-index-and-a-port-on-a-busy-machine.md | upgrades/side-effects/lookups-by-index-and-a-port-on-a-busy-machine.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets three lookups use an index so that the server stands still less often, and one finds a free port for a new agent also when the machine is very busy, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the three lookups a revert does. For the search for a port a revert does.

## Side-effects questions

1. **Over-block:** The two new indexes take a little space in files that exist. An address that does not answer within 0.3 seconds counts as not in use.
2. **Under-block:** Other slow places of the server stay as they are. The search still ends after five seconds without a port.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody gets a new right. Nobody gets a new right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The answers of the three lookups stay the same; an older version works with the new indexes. A port that is in use on another address of the machine is still passed over.
6. **External surfaces:** Fewer short pauses while Codex sessions run; Setup goes on with a port and does not stop.
7. **Multi-machine posture:** Each computer keeps its own indexes. A moved message carries no log file, so the lookup does not see it until this computer has bound it to a file of its own. Each computer looks at its own addresses. The server asks for a port once when it pairs with another computer, and that search is not longer than before.
8. **Rollback cost:** revert the commit, or one member's files. The lookups read whole tables again. The two indexes may stay in the files. A busy machine can leave setup without a port again. Nothing is stored.

## Framework generality

The lookup concerns Codex sessions; the two indexes do not depend on the engine. The search for a port does not depend on the engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The three lookups, joined with main, on 28 December 2026: without the change exactly the three planned cases fail, one for each lookup. With it the 110 test files of its list pass; three cases of the voice transcription are left out on every machine.
- The search for a port, joined with main, on 28 December 2026: without the change exactly the one planned case of its test file fails and the other 47 pass. With it the whole list of the change passes; three cases of the voice transcription and one of the messaging between agents are left out on every machine.

## 6b. Operator-surface quality

No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The lookup stays in its loop of 30 seconds and the tidying in its hour; both read less. No loop; one search for each setup, with one connection for each address of the machine.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Each lookup read the whole table. A lookup that was cut off counted every port as taken.

## Constitution check

Checked for each change between 26 and 28 December 2026 (the completed runs for the three lookups; one run for the search for a port), every run completed; every point is answered in the member's record: Completed runs for the three lookups, one point left about a conversation that moved to another computer, answered in the record of the change, One completed run for the search for a port, five points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Three lookups of the server no longer read a whole table

### Three questions

1. **Harm removed, and how often:** one lookup, asked every 30 seconds for each running Codex session, held the server for 102 seconds in six and a half hours, 40 times for more than one second, at most 2.2 seconds. The hourly tidying of the usage ledger held it five times, 6.2 seconds at most, and the tidying of the maturation records 33 times, 21.9 seconds in all. Nobody is answered in that time.
2. **Smallest change:** the lookup of the log file now asks for the newest row by its running number, one word in the query. For that order the table has an index already. The two tidying queries get one index each. Before, the lookup read and sorted every message of a conversation, and each tidying read every row to find the few that are due.
3. **Left out on purpose:** asking less often, a stored answer in memory, and other slow places of the server. With the index the question itself costs next to nothing.

### What is known and what is inferred

- Known: the two new indexes are built once, at the first start with this version, while the server waits. In a trial in memory that of the maturation records took 27 ms. For the usage ledger the whole table is read once, as each hourly tidying does today; that took 6.2 seconds at worst.
- Known: the tests prove how the database finds the rows, not how many seconds a busy server wins. In a trial on the stored messages of a live agent 136 lookups took 225 ms together before and 2 ms after. The stops are counted again for two days after the installation; none from these three lookups is expected.
- Known: the newest row is now the one with the highest running number and no longer the one with the latest time. The number is given in the order in which messages arrive. When a conversation moves to another machine, a moved row whose number is taken gets a new one at the end; the next message stands above it again.
- Known: after a revert the two indexes stay in the files. They cost a short entry for each new row and a little space, and the older version may use them for the same answers. Whoever wants them gone removes them by name; no row is lost with them.

### What changes

- `src/core/MomentumRolloutLookup.ts`: the query sorts by `ordinal` instead of `created_at`. The database walks back from the newest row and stops at the first match. The store of the messages itself is not touched.
- `src/monitoring/UsageLedger.ts`: an index that holds only the closed bindings, by the time they were closed. The tidying query stays the same.
- `src/monitoring/BlockerLifecycleLedger.ts`: an index of the maturation observations by their time, for the same kind of tidying.

### 1. Over-block

Each closed binding and each maturation observation now also writes one short index entry.

### 2. Under-block

Other queries that read many rows are not touched.

### 3. Level-of-abstraction fit

The lookup in the class that asks the question; the indexes in the two stores that own the tables, where their other indexes stand.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

Nothing is decided here; the same questions get the same answers.

### 5. Interactions

The indexes are created only when missing, so a second start does nothing. An older version of the program works on with an index it does not know. The lookup reads the store of the messages and never writes it, as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

Fewer short stops of the server while Codex sessions run.

### Self-action
A database made by an older version gets its index at the next start by itself.

### Simplest robust route
simplestRobustRoute: Required outcome: the lookup starts at the newest message of the session and stops at the first one that has a log file, as a rule the first or second. Only a session whose newest messages all lack one reads further back, and never more than its own messages. Asking less often is out, because a finished turn would then be noticed later. Failure prevented: a server that waits for the disk to find one row among thousands. Guard: three tests ask the database how it answers the very query the program runs.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine keeps its own files and builds its own indexes. Reason: an index is part of the local file and is never exchanged.

### Team posture
Audience: only the agent server itself. No person, page or route reads these indexes, and nothing in them is shared or sent. Who may see or act on the messages and records stays as it is: they are reached only through the routes of the server that already ask for its key.

### 8. Rollback cost
Revert the commit. Nothing else is needed. The two indexes may stay in the files; the older version works with them and gives the same answers.

### Seen before

- **Searched:** the queries on these tables and their existing indexes
- **Found:** the messages have an index by conversation and running number already; the other two tables have indexes for other questions
- **Differs:** a new index for the messages was built first and dropped again: the existing one answers the question when it is asked in the right order.

### Constitution check

It was run on this text and completed. It left one remark: after a move to another machine an older message can get a higher number and could supply an older log file. The reader looked at that place: a moved message carries no log file, so the lookup does not see it until this machine has bound it to a file of its own. Earlier runs on earlier texts asked what a revert leaves behind, what the tests prove and who the audience is; the text now says so.

### Second-pass review

**Reviewer:** No Security Stalls (non-author) read the code before the seal: PASS on the final head. No part can be left out. The order by running number is right also after a conversation has moved, because a moved message carries no log file. The two index lines cannot fail on an old store, since the columns they name stand in the older form of each table too.

## Member: Setup finds a port also on a very busy machine

### Three questions

1. **Harm removed, and how often:** setting up a new agent on a very busy machine no longer stops with "No free ports available". Seen in one full test run on 28 December 2026, in two cases, each green at the second try.
2. **Smallest change:** the search for a port asks the machine's own addresses directly, as it did for 127.0.0.1 already, and no longer waits for the program lsof. Only taking back the last rule would have brought back the older fault: a port in use on another address would be given away when the lookup is slow.
3. **Left out on purpose:** a longer time for the whole search, because the server also asks for a port once when it pairs with another machine and must not wait longer there; and the IPv6 addresses of network cards, because those of tunnels never answer and would cost time for every port.

### What is known and what is inferred

- Known: a listener that stands only on the IPv6 address of a network card is not seen any more. The trial bind that follows is on 127.0.0.1 only.
- Known: another address gets 0.3 seconds to answer. If the searching program itself stands still that long, a port in use only on that address can be missed. On 127.0.0.1 only a refusal counts as free.
- Known: the first repair is of the evening before and had this fault as a known limit in its own paper; it was judged too mild.

### What changes

- `src/core/AgentRegistry.ts`: the step that looks for a listener on other network addresses connects to each of them, all at the same time, instead of starting lsof. An address that accepts means the port is taken.
- `tests/unit/agent-registry.test.ts`: with a lookup program that never answers, a taken port is still passed over and a free one is found. The case for a listener on another address no longer needs lsof to be installed.

### 1. Over-block

A program of someone else that accepts a connection on that port gets one that is closed at once, as on 127.0.0.1 before.

### 2. Under-block

A listener only on the IPv6 address of a network card, and a program that starts to listen right after the search.

### 3. Level-of-abstraction fit

In the one place that chooses a port for a new agent.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

Whether an address accepts a connection is a plain fact. No case has to be weighed.

### 5. Interactions

The search first asks 127.0.0.1, then the other addresses, and then takes the port for a moment. Only the middle step changes. The five seconds for the whole search stay.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

A new agent can be set up while the machine is busy with something else.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the state of the machine does not decide whether there is a port. A longer limit is out, because the lookup can stand still for longer than any wait a person accepts. Failure prevented: no port at all, and two agents on one port. Guard: one test with a lookup program that never answers, once with a taken and once with a free port.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine chooses its own ports. Reason: machine-local, since a port belongs to one machine.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every caller that asks for a port, the tests of the file, and which own addresses answer on a machine with several networks
- **Found:** the setup of an agent, the first start, and one pairing step of the server
- **Differs:** the search already connects to 127.0.0.1; the other addresses were left to lsof.

### Constitution check

It was run once on this text and completed, with five remarks. Three concern the limits named below: an address that does not answer in 0.3 seconds or an IPv6 address of a network card says nothing, and the search ends after five seconds as before. They are accepted: treating silence as "taken" is exactly what left setup without a port, and the search now takes a small part of a second. The fourth asks for a ceiling on the connections made at once: there is one for each network address of the machine, a handful. The fifth asks for the original failure under load: it was replayed with a lookup of 3.5 seconds, where the old code finds no port and the new one does; the busy machine itself cannot be repeated on order.

### Second-pass review

**Reviewer:** Ladder Operations (non-author) read the whole code difference before the seal, with the steps of the search around it: PASS. Named as a limit for this paper: an address other than 127.0.0.1 has 0.3 seconds, so a standstill of the searching program together with a listener only there could miss a taken port. That needs both at once and is no worse than before the last change.
