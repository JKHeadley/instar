- **Harm:** a machine that has run too long, or hangs, is restarted only when a person taps a card. On 27 December 2026 the code had no path from “due” or “stuck” to a restart: the watch only wrote down what it saw. Until the tap comes, a stuck machine answers nobody and a due one becomes slower.
- **Smallest change:** the countdown, the shared record of the host, the lock and the two restart commands exist and are used unchanged. New are only the decision whether it may, the record of the yes with its check, and the record of which machine received messages when.
- **Left out on purpose:** only the development agent of Instar builds this part, as with the card for Restart now. Agents of other owners get it with the next numbered change, already ordered, after the first watched restart; until then their machine care only watches. A machine that stops at a password, or that cannot start the agent again without a person, still waits for one; that is read on the machine each time and not decided by its kind.

# Side-Effects Review — Group: a machine restarts by itself after one yes of its owner

**Version / slug:** `group-a-machine-restarts-by-itself-after-one-yes`

**Change class:** capability — ladder: entry: machineMaintenance.wedgeRestart

## Summary of the change

AutomaticRestart.ts decides and touches nothing. RestartGrant.ts holds the yes and checks it. ReceiverHistory.ts keeps which machine led when. ownerWords.ts collects what the owner wrote, RestartGrantReader.ts asks a model what it means. AutomaticRestartRunner.ts gathers the facts and hands over to the existing countdown. automaticRestartWiring.ts puts them together, and server.ts starts one look a minute.

## Composition

The single member is upgrades/side-effects/a-machine-restarts-by-itself-after-one-yes.md, with its plain record upgrades/side-effects/a-machine-restarts-by-itself-after-one-yes.eli16.md and its release fragment upgrades/next/a-machine-restarts-by-itself-after-one-yes.md.

## Decision-point inventory

Whether the words allow it is decided by meaning, by a model, with “unclear” as an answer that refuses. Whether the words are the owner’s own is decided by the logs. Everything else is a reading of the machine. None of them can be overruled by the agent.

## 1. Over-block

A machine that received messages and does not answer blocks a planned restart, also when nothing was written there. The refusal names it, and the card with one tap stays as the other way. The next look is a quarter of an hour later.

## 2. Under-block

A message that is only in the app on a sleeping machine is not seen. A machine that received messages before the records began is written down as unknown. Both stand in the specification.

## 3. Level-of-abstraction fit

Simplest sound route: the existing machine care: its plan, its shared host record, its countdown and its restart commands. No second path to a restart was made.

## Framework generality

A machine that is due for a restart, or stuck, waited until its owner tapped a card. After one yes for that machine the agent may now do it by itself, and looks before every restart whether that yes still stands.

## 4. Signal and authority

The owner gives the yes, by tap or in words, and anybody may take it back. The agent can only point to messages; each is checked in the logs, and words that do not clearly allow it record nothing. The file of the yes proves nothing by itself. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

One judgment is made by a model: whether the words of the owner allow the agent to restart this machine by itself, again and again. RestartGrantReader.ts asks it in two steps: first which of the later messages could bear on it, then one decision on those together with the messages the yes rests on. The answers are yes, not now, taken back and unclear. Only yes allows anything; no answer, an answer that cannot be read, or more messages than one look can take in all refuse. What the first step said of a message is kept as a digest and one bit, for the same yes, machine and question; the decision itself is made anew before every restart. The floors around it are not judged: whose words they are, the machine, the agent, the time and the cases in which a machine must not restart. The cases show both directions, and the reading of real words by a real model is the first step after the installation, while nothing can restart. Each call is recorded under its own name and listed among the uses of a model.

## 5. Interactions

The card with Restart now works as before and keeps its five minutes. The tap on the card that asks to keep a machine healthy, which already names restarts, also counts as the yes; the card with Restart now never does and stays good for one restart. Off on the page for machine care takes it back. Another agent on the same machine tells its own sessions from the shared record.

## 6. External surfaces

The owner is told by day, or when the machine is stuck, one message before with Cancel; at night only the one afterwards. A machine that is not back after 20 minutes is reported by the one that leads. When the restart by itself is on and his words cannot be read or are unclear, he gets the existing Restart now card by day, one for one due restart, with one sentence saying why. A pause, a word that takes the yes back and the practice mode bring none. The status of machine care says whether a yes stands and why not.

## 7. Multi-machine posture

Each machine has its own yes, record and countdown. An agent with a single machine restarts it like any other; the question about another machine falls away there. With several, two never restart at the same time, and a planned restart waits until another one is well enough to take over. What the owner wrote is asked from every machine that may have received it.

## 8. Rollback cost

Setting machineMaintenance.byItself to off stops it at once. Reverting the commit leaves four small files that older code does not read; the card stays as the way to a restart.

## Conclusion

After one yes a machine can be restarted when it is needed, and one word of the owner is enough to stop it. It begins by only writing down what it would do. After the installation the yes is recorded for one machine while it still only writes down, and its log is read. Then one restart by itself is watched at night from another machine: who was told, how long it took and whether every agent came back. After that each restart leaves its row in the record of the host and its proof afterwards, and each refusal its reason, so that restarts by itself can be compared with those by hand.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One look a minute; after a refusal the next one comes a quarter of an hour later. In one window an unchanged no, and an unchanged yes in practice mode, asks no model again, also after a new start of the server. The existing brakes hold: none within six hours of a start, one planned restart in five days, two in a day and three in a week for a stuck machine, none after three that were called off in a week or after one whose proof failed. All messages since the yes are read, in parts; if they are more than one look can take in, that is no answer, refuses, and the next look goes on from there. A countdown always ends: with the restart, with Cancel, with a word of the owner, or at the last look. After an attempt whose result is unknown nothing further starts by itself.

## Evidence pointers

tests/unit/machine-restart-by-itself.test.ts, tests/unit/machine-maintenance-watch-only.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/e2e/machine-maintenance-lifecycle.test.ts. After the installation the yes is recorded for one machine while it still only writes down, and its log is read. Then one restart by itself is watched at night from another machine: who was told, how long it took and whether every agent came back. After that each restart leaves its row in the record of the host and its proof afterwards, and each refusal its reason, so that restarts by itself can be compared with those by hand.

## Seen before

- **Tried by hand before the counted runs:** 29 decisions with invented facts, 18 cases in which it must not restart, each at the start and again directly before the command, and the real server path from the first yes to its withdrawal. No trial could reach a real restart.
- **Found by the reader and repaired:** a tap of another owner or of another agent on the same machine counted; a machine whose message log was lost was taken for read; another machine without an address was left out, as if there were only one; a card removed while the words were read was not noticed; a machine that went away between two pages was taken for read to the end. Each has its own case now.
- **Found by the second look and repaired:** all messages since the first yes were read again every quarter of an hour, and more than one look could take in would have blocked for good. Only new or changed messages are read now, in parts, and a look that is not enough goes on at the next one.
- **Limit:** a message typed in the app that is only on a sleeping machine cannot be seen from another one. The overview says so.
- **Limit:** nobody kept a record of which machine received messages before this version. That time is written down as unknown and stops nothing. If the record is lost later, every yes given before blocks until the owner gives a new one.
- **Limit:** all of this runs under one login of the machine. It protects against a mistake and against an old record, not against a program that can already write as that login.
- **Not tried yet:** the reading of real words by a real model. That is the first step after the installation, while it only writes down.

## Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named fourteen points; all are answered here.

- **A single machine.** It restarts like any other. Only an agent with several machines waits until another one is well. The text says so now, and a case holds it.
- **Which tap counts.** The card that asks to keep a machine healthy names restarts and is a lasting yes for that machine. The card with Restart now is good for one restart and never counts. The text named only "the card" before.
- **Anybody may take the yes back.** Taking it back can only leave a machine running. It gives nobody a right, it is written down with who did it, and the owner is free to say yes again. A question about who asks would delay the one step that must never wait.
- **The agent and its own safeguard.** All agents of a machine run under one login, so no file there is safe from a program that can write as that login. The limit is named openly. The yes therefore does not rest on its file: it is looked up in the messages again before each restart.
- **Twelve parts of messages.** Nothing is cut. A message that was read once for this yes is not read again unless it changed, so twelve parts are for new messages only. If one look is not enough, there is no answer, that refuses the restart, and the next look goes on from there.
- **A quarter of an hour after a refusal.** A planned restart has a whole night. A look asks other machines and may ask a model, so it is not repeated each minute. A machine that is connected again a minute later costs at most that quarter of an hour, once.
- **Twenty minutes until a missing machine is reported.** It is a message, not an action. A start with all agents takes some minutes; an update in progress stops the restart before it begins. A report that comes early does no harm, and one that never comes would.
- **Restarts that do not help.** The brakes of the shared record end it: none within six hours of a start, one planned restart in five days, two in a day and three in a week for a stuck machine, and none after one whose proof failed. They are counted per machine, for all agents on it, and no setting loosens them.
- **A look that repeats.** One look a minute reads a clock. Only when a restart is due does it read more, at most once in a quarter of an hour and only in the night window. Each refusal is written down.
- **The way to the others.** The class line named no ladder. It now names the existing entry for stuck machines, under which this belongs: writing down first, then one watched machine, then the owner's other machines, then all agents.
- **Agents of other owners.** Only the development agent builds this part today, as with the card for Restart now. The next numbered change brings it to all others and is already ordered.
- **Windows.** No kind of machine is excluded. Each machine is asked whether it can start its agent again without a person, and today a Windows machine answers no. When it can, nothing here has to change.
- **The judgment of a model.** The record said that no model is asked. That was a sentence of the form, and it was wrong. Section 4b now describes the judgment, its floors and its cases.
- **What shows that it works.** One watched restart proves the way, not the benefit. Every restart and every refusal leaves its row, and the text now says what is compared.

## Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 220a9bef934ce06113b54ec6c54211657624f8c8

- The second reader, echo-identity-and-security-levels, gives CODE PASS on the same head; that session ran the reader of the words with invented messages and a stand-in for the model, and found that the kept file holds no text of a message.
- First reading: a tap of another owner or of another agent on the same machine counted, and a machine whose message log was lost was taken for read. Both are repaired, each with a case.
- Second reading: every message since the first yes was read again at each look, and more than one look could take in would have blocked for good. What was read once is kept now, for one yes, one machine and one question, and a look that is not enough goes on at the next one.
- Second reading: an owner whose words were unclear heard nothing. He gets the existing card now, once for one due restart, by day, and never for a pause, a withdrawal or the practice mode.
- Note that holds nothing: on a machine with Linux one argument of a program is limited to a smaller size than one part of the messages. There the reading would find no answer and refuse. No such machine is among those this part is for today.
- Note that holds nothing: the writer never keeps a yes that restarts; the reader could check that once more. This goes into the next change of this file.
