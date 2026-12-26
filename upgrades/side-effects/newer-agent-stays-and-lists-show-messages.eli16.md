# A handed-over conversation keeps its new agent, and a project list shows the last message

**Change class:** correction — corrects: observed: shown on 25 December 2026 with the real conversation record and made-up agents: a start that ended late put its own name and session over a newer handover; no live case is known; on 25 December 2026 an agent asked for the projects showed about a third of them with an old date although somebody had written in most of those topics that day — surface: the record of a conversation with another agent on the same machine and the answer to the question which projects there are

These two small changes share no file and are tested together.

For each conversation the program keeps a card that says who the other agent is and which session answers. If the conversation was passed on while a session was still starting, the finished start wrote the old names on the card again. Now it looks at the card once more while writing and leaves a newer one alone.

A project has a small card, and the card carries the date on which somebody last changed it. The agent showed that date, so a busy project looked abandoned. Now it goes by the last message in the topic and names a project only if nobody has written there for a week or more.

To undo both, revert the change.

## A start that ends late leaves a newer handover alone

Several agents can live on one computer and write to each other. For each conversation the program keeps a card. On it stands who the other agent is and which session is answering.

When a message comes in and no session is running, one is started. That takes some time. The program used to remember who had written, start the session, and then fill in the card.

Now imagine that the conversation is passed to a different agent while the session is still starting. The card is changed and shows the new agent. A moment later the start is finished, and the program fills in the card with what it had remembered from before. The new agent is wiped off the card. Its next message no longer finds its conversation and lands in a new, empty one.

The program did check the card, but too early: it only asked at the beginning who was on it. What happened during the wait it did not notice.

Now the program looks at the card before it starts and once more when it writes. If the card shows a different agent by then, it keeps the newer agent and session. If nothing changed, or only the same agent was written down more exactly, it fills in the card as always.

When two agents have the same name, the program can tell them apart if their verified signing keys differ. The session that already started can continue processing the original message.

This was found by reading the program and shown with made-up agents. We do not know of a case where it happened.

To undo the change, revert it.

## A project list goes by the last message

An owner can ask the agent: which projects are there? The agent answers with a list and the state of each project.

Each project has a record, a small card with its name and goal. The card carries the date on which somebody last changed the card. Nobody changes it while the work goes on, so the date gets old quickly.

In a test on December 25 the agent put that date behind about a third of the projects and wrote that their record had not been updated since then. In most of those topics somebody had written on the same day. An owner who reads such a list believes that the work has been lying still for a month.

Now the guide says: never show the date of the card. What counts is the last message in the topic, and the server knows it. Only a project without a message for a week or more is named, with the date of its last message. And the guide says that this does not mean the work stands still, because work can go on without a message.

The agent also leaves out what it still has to do itself. The owner asked for the projects, not for the agent's list of chores.

Nothing in the program itself changes. Agents that are already installed get the new text with their next update.
