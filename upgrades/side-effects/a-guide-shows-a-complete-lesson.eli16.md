# A guide shows a complete lesson, and four small things work as they should

**Change class:** correction — corrects: observed: the example in the memory guide left out two required parts of a lesson, and following it led to a refusal, reported on 15 December 2026; after the old projects of a conversation were archived and a new one was registered, the overview still called the conversation ambiguous and showed the name of an archived project, reported on 13 December 2026; the watchdog stopped a helper that was supposed to wait quietly for work, and its tools disappeared from the conversation, reported on 16 December 2026; a person who is not on the allowed list got a private refusal after every ordinary message in a channel, although nobody had addressed the agent, reported on 18 and 19 June 2026; shown on 25 December 2026 with a made-up folder: the rules for a Git backup were only written when no ignore file was there — surface: the instructions an agent reads for tidying its memory and the overview of the projects of an agent and the desktop tools of a conversation and what people in a Slack channel see of the agent and the Git backup of the agent folder

These five small changes share no file and are tested together.

An agent has a guide for saving useful lessons while it tidies its memory. The old example left out details the service requires, so saving a lesson could fail. The corrected guide shows what to include. An update keeps your own notes.

When an old project was archived and a new one started in the same conversation, the overview said that it did not know which project was meant. Now archived projects no longer count there. Two projects that are not archived are still a question.

The helper that serves desktop tasks can spend a long time waiting. The watchdog now recognizes how it is started and lets it wait. Other commands are still checked if they appear stuck.

People in a Slack channel who are not on the allowed list of the agent got a private refusal after every message, even when they only talked to each other. They now get it only when they address the agent. Who may use the agent has not changed.

Instar now stops a Git backup before it uploads settings, machine keys or the secret store, even for an existing destination. Earlier copies stay unchanged. Instar leaves the files on your machine. If a backup stops, check its status before retrying. A backup without such a file is made and sent as before.

To undo all five, revert the change.

## The memory guide shows a complete lesson

While tidying its memory, an agent may spot a pattern worth remembering. The memory guide includes an example that shows how to send that lesson to the service that records it. On 15 December an attempt following the example was refused. The example gave the lesson a category and an insight, while the service expected a short title and a description.

The corrected example gives the agent a place to name the pattern and explain what to keep. Those words also give the service enough context to prepare a supporting note. The same checks still apply when the agent sends a real lesson.

New agents get the corrected guide when they start. Existing agents may have a shared guide and separate copies for the programs they use. The updater looks for the exact old example in each copy and changes just that part. A personal note beside the example survives, and a rewritten example stays as written. Running the update again leaves the corrected text alone. No example is sent to the service during the update.

To undo the change, revert it.

## An archived project is not a second one

Your agent keeps an overview of the projects it works on. Each project belongs to one conversation. If two projects sit in the same conversation, the overview can not know which of them is meant. It then says so, and that is right.

When a project is over, it can be archived. That is like putting a folder into the cellar: it is kept, but nobody works with it any more.

The overview did not know the difference. Somebody had put two old folders into the cellar and started a new one in the same conversation. The overview still counted three folders and said: I do not know which one you mean. It even showed the name of an old one. And there was no way out, because a folder in the cellar still carries the number of its conversation, and nobody can take that off.

Now the overview looks only at the folders on the desk. If exactly one is there, that is the project. If two are on the desk, it still asks, also when one of them is paused, finished or given up, because then somebody should decide. Putting a folder into the cellar is that decision, and now it works.

To undo the change, revert it.

## The desktop helper may wait for work

Some tools need to stay open between requests. Desktop Commander is one of them. Claude Code starts a helper for a conversation, and that helper can spend a long time waiting before the next request arrives. The watchdog also looks for commands that have stopped making progress. A quiet helper and a stalled command can look much alike.

On 16 December the watchdog stopped the helper. The conversation continued, but the agent could no longer use the desktop tools it had been given. The existing list of helpers covered a different group of packages. A later report about a document tool belonged to that group and already had a correction.

Starting the tool takes several steps. The launcher starts a shell, which starts the program that actually answers requests. Keeping the launcher alive would do little good if the watchdog stopped that program on the same pass.

The watchdog now recognizes the direct launch under Claude Code. It follows the named steps back to the launcher for up to two generations. It still checks unrelated work below the tool. A different program with a similar name receives the usual review.

To undo the change, revert it.

## Ordinary Slack talk brings no refusal

An agent in a Slack channel can be told whose messages it may act on. Anybody else gets a short private notice: you are not authorized to interact with this agent. That is right when somebody talks to the agent.

But the notice came after every message, also when two people simply talked to each other in the channel and never thought of the agent. Imagine a doorman who steps up to every passer-by on the pavement and says "you may not come in", although nobody wanted to. A person in such a channel reported it in June, and the place in the program was still the same.

Now the agent first asks: was I addressed at all? A direct message counts, a mention counts, and the command that lists the conversations counts. Then the refusal comes, as before. Ordinary talk is passed over in silence.

What does not change is the refusal itself. A person who is not on the list still reaches nothing: no command, no session, no answer. Two things are worth knowing. In a workspace where the agent answers every message without a mention, such a person now gets no explanation unless they mention the agent. And in the first moment after a start, when the agent does not yet know its own name in Slack, a mention is not recognised and brings no notice either.

To undo the change, revert it.

## Git backups leave local files out

An agent can keep a backup of its folder with Git. Most of the folder belongs in it: the notes, the memory, the description of the agent. Some files should never leave the machine: its settings, its keys and the store with the secrets.

Think of somebody who packs a suitcase with a list on the lid: "The house keys stay here." So far this list was put on the lid only if there was no other list yet. Now the missing lines are added to a list that is there. And before the suitcase leaves the house, somebody looks inside once more. If the keys are in it, it does not leave.

The look is done by Git itself. It gives the names of all files that would go out, also of those that were taken out again later. Only names are read, never the contents.

What stays as it is: copies that already exist. The change does not remove anything from them. The owner's own rules stay in the file too. If one of them takes such a file back in, the backup stops, so that the owner can decide.

It was tried with made-up folders and made-up contents.

To undo the change, revert it.
