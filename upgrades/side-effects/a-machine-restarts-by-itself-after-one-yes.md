# A machine restarts by itself after one yes of its owner: side effects

**Change class:** capability — ladder: entry: machineMaintenance.wedgeRestart

Tier 1. Runtime file: src/commands/server.ts, src/server/routes.ts, src/server/AgentServer.ts, src/core/attribution/attributionRuntime.ts, src/core/attribution/ownerWords.ts, src/monitoring/automaticRestartWiring.ts, src/monitoring/RestartGrantReader.ts, src/monitoring/machineMaintenance/AutomaticRestart.ts, src/monitoring/machineMaintenance/AutomaticRestartRunner.ts, src/monitoring/machineMaintenance/RestartGrant.ts, src/monitoring/machineMaintenance/ReceiverHistory.ts, src/monitoring/machineMaintenance/RestartNowController.ts, src/monitoring/machineMaintenance/RestartActuator.ts and the lists that name them, docs/specs/machine-self-maintenance.md, docs/specs/machine-self-maintenance.eli16.md, docs/LLM-ROUTING-REGISTRY.md. Test file: tests/unit/machine-restart-by-itself.test.ts, tests/unit/machine-maintenance-watch-only.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/e2e/machine-maintenance-lifecycle.test.ts.

- **Harm removed.** A machine that has run too long, or hangs, is restarted only when a person taps a card. On 27 December 2026 the code had no path from “due” or “stuck” to a restart: the watch only wrote down what it saw. Until the tap comes, a stuck machine answers nobody and a due one becomes slower.
- **Smallest change.** The countdown, the shared record of the host, the lock and the two restart commands exist and are used unchanged. New are only the decision whether it may, the record of the yes with its check, and the record of which machine received messages when.
- **Left out on purpose.** Only the development agent of Instar builds this part, as with the card for Restart now. Agents of other owners get it with the next numbered change, already ordered, after the first watched restart; until then their machine care only watches. A machine that stops at a password, or that cannot start the agent again without a person, still waits for one; that is read on the machine each time and not decided by its kind.
- **Over-block and under-block.** Over-block and under-block: which restart is refused and which one runs.
- **Failure.** Whatever cannot be read is a no: the record, the words, the model, the list of machines, the people logged in, the power, the running programs. A damaged record gives no right.
- **Does the server wait?** Sessions on the machine get ten minutes to save. Only a counted test run in progress moves the time, by at most 30 minutes. Reading the words of the owner takes one or a few model calls per planned restart and holds up nothing else. In one night an unchanged no is not asked again.
- **Layer and authority.** The owner gives the yes, by tap or in words, and anybody may take it back. The agent can only point to messages; each is checked in the logs, and words that do not clearly allow it record nothing. The file of the yes proves nothing by itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine has its own yes, record and countdown. An agent with a single machine restarts it like any other; the question about another machine falls away there. With several, two never restart at the same time, and a planned restart waits until another one is well enough to take over. What the owner wrote is asked from every machine that may have received it.
- **External surfaces.** The owner is told by day, or when the machine is stuck, one message before with Cancel; at night only the one afterwards. A machine that is not back after 20 minutes is reported by the one that leads. When the restart by itself is on and his words cannot be read or are unclear, he gets the existing Restart now card by day, one for one due restart, with one sentence saying why. A pause, a word that takes the yes back and the practice mode bring none. The status of machine care says whether a yes stands and why not.
- **Rollback.** Setting machineMaintenance.byItself to off stops it at once. Reverting the commit leaves four small files that older code does not read; the card stays as the way to a restart.
- LIVE: practice until 30 December 2026, Machine Stewardship, because a restart ends the work that runs on a machine; it is switched on for one machine after one restart was watched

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

## Framework generality

A machine that is due for a restart, or stuck, waited until its owner tapped a card. After one yes for that machine the agent may now do it by itself, and looks before every restart whether that yes still stands.
