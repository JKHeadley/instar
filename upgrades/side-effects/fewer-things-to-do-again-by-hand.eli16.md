# A lasting yes holds, a search shows near matches, pauses ask nothing, cards reach a chat

**Change class:** correction — corrects: observed: An owner had already allowed an agent to keep working alone, and the autonomous skill refused because the order arrived as a forwarded one, so the owner had to say it again.; A trial server left a private phone address pointing to a closed port after it stopped on 31 December 2026.; A priority card proposed lowering the priority of stalled projects based on delay alone. It was withdrawn.; On 30 December 2026 cards on the work board that have no conversation of their own offered no way to ask about them.; The search for who said something answered that nothing was found although the right message stood first among the word matches, and the same question found it a minute later. — surface: the start of an autonomous run and mobile pairing over Tailscale Serve and the project priority card and the opened card on the work board in the web dashboard and GET /attribution/find, the search a person or an agent starts

These five small changes share no file and are tested together.

You tell a gardener: come whenever the hedge needs it, no need to ring. The next week the gardener rings again, because a neighbour passed the message on. Now the gardener looks for your own note, checks that you wrote it and what it allows, and then starts. A yes for one job stays a yes for one job, and stop always means stop.

A guest in a shared house put a sign with an arrow at the front door and moved out after a quarter of an hour. The arrow still pointed to the empty room, and the people who live there did not dare to touch it. Now guests put up no sign.

A parent sees that one of the children has not touched the piano for a week and asks: shall we stop the lessons? But the child was only ill. Now nobody asks because of a pause alone. The question comes only when the goal is reached, or when two children need the one piano at the same hour.

On the kitchen board of a hostel hang slips of paper. Now a slip without its own pencil has a small tab. Pull it, and the right notebook opens with the line already written: what is the latest on this slip? You can change it or rub it out. Only when you hand it over does anybody read it.

You ask a librarian for a letter with a certain sentence. The librarian has it in the hand but is not sure that it proves your point and says: nothing found. Now the librarian lays the three nearest letters on the table and says plainly: these only share words with your question.

To undo all five, revert the change.

## A lasting yes of the owner lets an agent start unattended runs again

Imagine you tell a gardener: come whenever the hedge needs it, you do not have to ring first. The next week the gardener rings anyway, because a neighbour passed the message on and he takes no orders from neighbours. You say it again. And the week after, again.

That is what happened here. An agent may work alone for hours only if its owner said so. That is right. But it said no to every order that reached it through somebody else, even when the owner had long said yes.

Now the agent goes and looks. It finds your own message, checks that you wrote it and not somebody else, and reads what it allows. A yes for one job stays a yes for one job, even if the job takes a week. Only words that allow new runs again and again count as a lasting yes. If something is unclear, it asks you, as before.

You can always say stop. The agent stops at once and does not start again by itself. And a lasting yes opens no other door: it may not spend more, write to more people or touch other people's things.

To undo the change, revert it.

## Temporary servers leave the private phone address free

A phone can reach a server through a private address on the computer. A temporary server used to be able to claim that address when it was free. After the trial ended, the address could still lead to a closed port. A temporary server now leaves the address free. An agent set up with --keep is a lasting agent and can still claim it.

The computer checks where the address leads before it makes any change. If the address already leads to another program, the regular server leaves it alone. That is why the end of a short trial could leave a phone unable to reach the regular server through that address.

When a temporary server sees a free address, it now explains in its health report why it left it free. It can still look for other ways for a phone to connect. The check also works when the trial was recorded on disk during startup.

The change prevents new entries from marked temporary servers. It leaves earlier entries alone. A server started without a trial record follows the same rule as a regular server.

To undo the change, revert it.

## Ask about changing project priority only when the reason still holds

Your agent can suggest a change to project priority again. You decide whether to accept it. A delay by itself no longer brings you a question.

Your agent looks once a day from 9 a.m. local time. It can suggest a change when every top-level milestone is confirmed complete, or when two different projects are competing for the same subscription. In the second case, each project must have a confirmed wait that still blocks active work. The suggestion explains the conflict without naming the account.

If the reason disappears before the card opens, the agent leaves the whole card out so the choices keep their meaning. If you decline a suggestion, filing the same wait again does not bring it back. You can still set priority yourself.

For example, a project waiting for a reply can still receive its usual reminder. That wait alone gives your agent no reason to ask you to move the project down your list.

To undo the change, revert it.

## A card without a chat of its own leads to the chat of its project

In the kitchen of the youth hostel hangs a board with slips of paper. "Mend the big pan." "Order oats." Some slips have a pencil on a string, so you can write a question on them.

Most have none. If you wanted to know about the pan, you had to find out who looks after the pans, look for that group’s notebook among twenty on the shelf, and explain which slip you mean.

Now such a slip has a small tab at the bottom. Pull it, and the right notebook opens at the last page. The line is already written in pencil: "What’s the latest on the slip ‘Mend the big pan’?" You can change it, rub it out or leave it. Only when you hand it over does anybody read it.

If the notebook is locked for you, or nobody knows which one it is, there is no tab. It never opens a wrong notebook. And if you had already begun a sentence there, your sentence stays.

To undo the change, revert it.

## The search for who said something shows word matches instead of nothing

You can ask your agent who said something, and when. The agent looks through the messages you are allowed to see. First it collects the messages that share words with your question or with another wording of it. Then a small model puts the best ones on top.

Sometimes that model answered that none of the messages proves the claim. A question proves nothing either, so this happened with good questions too. You then read "Nothing found", although the right message had already been collected. A minute later the same question could find it.

Now you see the three best messages in that case. Each one says that it only shares words with your question and does not prove who said it. "Nothing found" stays for the case that no message shares a word, and it still says that this proves nothing.

The model also has a limit of time now. If it is late, you get the word matches and a sentence that says so, instead of a page that never answers.

To undo the change, revert it.
