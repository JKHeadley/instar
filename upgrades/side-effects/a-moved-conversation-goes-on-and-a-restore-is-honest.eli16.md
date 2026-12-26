# A moved conversation goes on, a restore promises only what is there, old agent cards can go, projects carry their topic names, and three unused parts are removed

**Change class:** correction — corrects: observed: on 25 December 2026, in two of two test moves of a Codex conversation, the messages behind the one being answered stood still; one move was watched to its end, after 15 minutes; nothing but tests has loaded three modules since May 2026, while three pages described them as parts of the system; on 25 December 2026 a reading of the setup wizard found that it promises "all its memories" after looking only whether three files are there; on 25 December 2026 nine withdraw calls on one installation were refused with 409 not-withdrawable for never-started cards of the agent that read needs-approval; on 25 December 2026 an owner who asked for the projects got a list under internal record names — surface: after a conversation moves to another machine, the next messages are answered at once and the code and three pages of the documentation and the setup wizard, the greeting after a restore from GitHub and the agent can take its own never-started card off the Work Board also when the card waits for an approval and an agent that is asked which projects there are answers with the names of the Telegram topics

These five small changes share no file and are tested together.

A conversation can move from one machine to another. A message that the old machine was just answering still stood as "being answered" on the new one, where it was never typed, so the next messages waited behind it for up to 15 minutes. Now it is closed when the new conversation starts, with the mark "unknown", and the next messages go on in their order. It is not typed a second time.

In May three helpers for agents on several computers were written and never connected. Other parts do this work today, so the unused ones are removed, together with the tests that only looked at them. Nothing you can see changes.

If you bring your agent to a new machine from GitHub, it no longer claims that everything came back. It says that its identity and memory notes are there, and that open promises, settings, sign-ins and past conversations are usually not in that copy. Keep the old machine and its backups until you have checked.

An agent makes cards for its own work. When such work never began and is no longer needed, the agent can now put the card away also when the board shows "needs approval" although nobody was asked. The card is kept and can be brought back. Cards that a person opened or touched stay as they are.

An owner knows the projects by the names of the Telegram topics. When asked for the projects, an agent sent the names of its own records, and the owner did not recognise them. The guide every agent reads now says: list each project under the exact name of its topic, with emoji and link, and use the records only for the status.

To undo all five, revert the change.

## A moved message does not hold up the next ones

An agent can run on several machines. A conversation can move from one machine to another, for example when the first one is busy. The messages that are still open move along, so that none is lost.

With Codex, a coding agent, each message is typed into its window, and Instar waits until Codex has answered before it types the next one. A small list on each machine says which message is waiting, which is being answered and which is done.

We tried two moves while Codex was in the middle of an answer. Both times the old machine still gave the answer. But the list had already gone to the new machine, and there the message still stood as "being answered". The new machine had started a fresh Codex conversation, in which that message was never typed. So nobody could finish it there, and the next messages waited behind it. In the move that we watched to its end this took 15 minutes, until Instar gave up on the message by itself.

The change ends this wait. When the new conversation starts, a message that came with the move and was already typed on the old machine is closed at once. It gets the same mark, "unknown", that it got after 15 minutes before. The next messages then go on in their order.

The closed message is not typed a second time, because the old machine may have answered it already. If the old machine could not finish, the first text in the new conversation says that the conversation has just moved and that the agent should check what was already done. The list still shows whether Codex had received the message, and it never says "answered" when there was no answer.

Messages that were only waiting are not touched. Conversations that did not move are not touched either.

Today this can only happen in our test setup, because the part of Instar that watches Codex's answers is not switched on for daily use. It has to be right before that part is switched on.

There is no new setting. To undo the change, revert it.

## Three parts that were never connected are removed

An agent can run on several computers. In May three helpers were written for that. One was to work out how busy a computer really is when several agents share it. One was to lead a conversation safely from one computer to another. The third was to stop two computers from answering the same message.

None of them was ever connected. Today other parts do the work. Each computer measures its own load, and new work goes to the one that is free. When a conversation moves, the old computer first lets the running answer finish, closes its session and then hands over. And every message is noted when it arrives and when it is answered, so a message that comes twice is recognized.

The third helper would not have fitted in any case. It asked which computer leads, while today a conversation may also run on a computer that does not lead. There is one short moment that nothing covers: for a few minutes after a computer comes back, an old session on it may still answer. That was the same before, and its owner accepts it for the present.

The unused helpers still cost something. Every full test run compiled and tested them, and three pages described them. So they go, with the tests that only tested them. Test cases that also cover living parts stay and check those directly. The pages now describe what really runs.

Nothing you can see changes. If the removal turns out to be wrong, undoing the change brings the files back.

## A restore promises only what came back

An agent can be brought to a new machine from its copy on GitHub. The setup wizard fetches the copy, looks whether three files are there, and greets the person.

The greeting said that the agent was back "with all its memories and identity intact". Nobody had checked that. The copy on GitHub leaves several things out on purpose: open promises, settings, sign-ins and past conversations. It is like a mover who counts three boxes and says that the whole household has arrived. Somebody who believes that may wipe the old machine, and then those things are gone. This was found by reading on 25 December 2026. Nobody has reported it.

Now the greeting says what is there: the identity and the memory notes. It also says what the copy usually leaves out, and that one should look for it on the old machine or in a separate backup. It asks the person to keep both for now.

What a backup holds does not change. Only the words are different.

To undo the change, revert it.

## A never-started agent card can be put away

The Work Board shows work as cards. An agent also makes cards for its own work, and sometimes that work is never started because it was done another way or is no longer needed. Then the agent should be able to put the card away.

Since a recent change it can, but only when the card shows the words "not started". Some older cards were written with a recommendation, as if somebody was going to approve them. The board shows those as "needs approval", even though nobody was ever asked and nothing ever happened. For the agent the door stayed shut: every try was refused, and the cards stood on the list for weeks.

Now the board looks at what really happened. If no person touched the card, no session was given the work, and nothing was recorded as done, the card never started, whatever word it shows, and the agent may put it away with a reason.

Everything that protected cards before still does. A card that a person opened, asked for or touched stays with that person. A card on which work was done stays. A card that was put away is kept, with its reason, and one call brings it back.

## Projects are listed under the names of their topics

An owner talks with the agent in Telegram. Each project has its own topic there, with a name and often an emoji in front. That is how the owner knows the projects.

The agent keeps its own records of projects too. Their names were made up by agents, for agents. When an owner asked which projects there are, the agent read those records and sent the list. The owner could not recognise the projects in it.

The cause was one line in the guide that every agent reads. For the question "What are we working on?" it named only the internal records as the place to look.

Now that line says: each project is listed under the exact name of its topic in Telegram, with the emoji and a link. Topics that are no project stay out of the list. The records are used only to say how a project stands. If a project has no topic, the agent says so and does not invent a name.

Nothing in the program itself changes. Agents that are already installed get the new line with their next update.
