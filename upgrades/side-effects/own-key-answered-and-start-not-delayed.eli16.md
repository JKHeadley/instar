# Computers with their own key answer each other, and a busy one no longer delays the start

**Change class:** correction — corrects: observed: on 25 December 2026 one computer refused 93 and 159 questions of the leading one in two hours because of a different access key; the server stood 1.5 to 25 seconds at its start waiting for a round through all other computers, in seven starts of one day; 534 of 597 seconds of server freezes lay in no recorded call, and the line could not tell a wait from a missing processor — surface: the pages that show several computers of one agent and the server takes messages again sooner after a restart and the line about a freeze of the server

These three small changes share no file and are tested together.

A page that shows several computers asks each of them for its part. Many of these questions still carried the key of the asking computer, so one with a different key refused them. Now sixteen of them are signed like the other questions between computers, and a test finds the next forgotten one.

Two computers of the same agent check once a minute whether each reaches the other. At its start the server waited until the first of these rounds was through, and messages waited during that time. Now the round runs beside the start.

When the server stands still for a second or more, it writes one line that says how long and what ran. The line now also gives two counts of the system: many interruptions point to a busy processor, few point to a wait.

To undo all three, revert the change.

## Sixteen more questions between computers are signed

Change class: correction — corrects: observed: on 2026-12-25 one machine refused 93 and 159 questions of the leading machine in two hours because of a different access key — surface: how a machine reads attribution, quota, subscription, passkey and app pages of the other machines

Imagine several offices of one firm. Each has a lock of its own. When one office wants to know something from another, it writes a letter and signs it. The other office knows the signature and answers. Nobody hands over a key.

Some questions already work like that. Many others did not. For those, the asking office still sent its own key along, and an office with a different lock said no. So a page about all the offices was missing one of them, and a notice said that this office refuses everything. That was not true.

Now these questions are signed as well. Each one is on a list with its exact wording. The answering office accepts only what is on the list.

One question is special. The page about passkeys must know who is asking, because an office that was shut out must not get an answer. The asking office does not get to say who it is. The answering office takes the name from the signature that it has just checked. If there is no checked name, it gives no answer.

Some questions stay off the list on purpose. Asking for the team page can send a notice to the owner, so it must not be asked by the way. Files and live streams do not fit into a signed letter. The list of orders is almost too thick for one, and it grows every day; it needs to be made shorter first.

So that no question is forgotten again, a test reads the program and looks for every question to another office. If one is neither on the list nor named as an exception with a reason, the test fails. It can only see questions whose address is written out in the program. An address that is put together while running is not seen.

## The start of the server does not wait for other computers

**1. Harm removed.** While the server starts, messages wait. The start stood still until every other machine had answered one question about the SSH way between them, one machine after the other, with up to 15 seconds for each. In seven starts this took 2, 1.5, 11, 5.5, 25, 16 and 18 seconds.

**2. Smallest change.** The first round is started, and the start goes on. The same round repeats every minute anyway, so nothing is left out.

**3. Left out.** The round itself stays as it is: which machines it asks, how long it waits and what it does with the answers. No new setting.

## What already exists

Two machines of the same agent can check whether each reaches the other over SSH. They tell each other their keys and then prove the way. The state is asked for when somebody needs it.

## What is new

Until the first round is through, the state says "not proven yet". It said so before too, only that nobody could ask, because the server was not open.

A round that fails as a whole is now written down. Before, a failing first round switched the check off until the next restart, and a later one was an error nobody caught.

## What could go wrong

Something could rely on the proof in the first seconds after the start. All places that use it were read: each asks at the moment of use and treats "not proven yet" as "no". Taking the change back brings back the wait.

## What needs a decision

Nothing.

## The line about a freeze tells a wait from a busy processor

**1. Harm removed.** The server sometimes stands still for a second or more, and messages wait during that time. In about seven hours this happened 292 times, 597 seconds together. Only 63 of those seconds lay inside a call that the server records by name. In most of the rest the main thread hardly computed. "It hardly computed" has two very different meanings: it waited for something, or it was ready and other programs had the processor. The repair is different for each, and today the note does not tell them apart.

**2. Smallest change.** The system already counts how often a process is interrupted and how often its memory must be read back from the disk. The note about a standstill now gives both counts for that stretch (and up to a tenth of a second before it). No new file, setting, timer or route.

**3. Left out.** Nothing is repaired by this, and nothing is decided by it. The counts cover the whole process, not the main thread alone, because Node offers them only that way. A third count, how often a thread gave the processor up by itself, was tried and left out: on this system it stayed at zero for a lock and for a started program.

## What already exists

The server beats ten times a second and notices when a beat comes late. It then writes how long it stood still, how long the main thread computed, and which named steps took the most time.

## What is new

Two numbers in the same line. An example: `main thread computed 1104 ms; process interrupted 1514x, memory read back 6x`. That one was a busy processor. The same line for a real wait showed 3 interruptions.

## What could go wrong

Someone could read the counts as proof. The guide for the agent says that they are a hint. If the change is wrong, taking it back removes two numbers from a line.

## What needs a decision

Nothing.
