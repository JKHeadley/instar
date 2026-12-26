# A private form answers the session that asked, running work is not started twice, usage numbers of other machines arrive, and the weekly idea review runs

**Change class:** correction — corrects: observed: a private submission started a second session even though a live session was already handling the conversation; a running session was declared not running and started again at 00:33, 00:41 and 00:47 on 25 December 2026; since 24 December 2026 nine starts of the leading machine each gave a false notice that other machines refuse its calls; 415 of 415 runs since 20 November 2026 ended with "Refusing to run ecosystem-ideas clone source root against the instar source tree" — surface: the notice about a private submission in a Slack conversation and the check whether an autonomous run still has its session and how the leading machine reads the usage numbers of the other machines and src/ecosystem/sourceSearch.ts

These four small changes share no file and are tested together.

When you submit private information through a form your agent sent in Slack, the receipt should go back to the conversation that asked for it. The server now looks there first. This avoids starting a second session when the first one is still there and ready to go on.

When your agent works by itself for a long time, a check makes sure that it is still running. It could look for an old name, take the running work for dead, start it again and tell you wrongly that it had stopped. It now recognises the running session. Work that has really stopped is started again as before.

A minute after its start the leading machine asks the other machines for their usage numbers. This one question still carried its own access key, so a machine with a different key refused it. Numbers kept there did not arrive, and a false notice said that the machine refuses all calls. Now the question is signed like the other reads between machines.

Once a week the agent looks at similar projects for ideas we lack. On a maintainer's machine this never worked: it wanted to put a copy of our sources into a folder that a guard protects, and stopped, 415 times since 20 November 2026. Now the copy goes into a temporary folder and is removed afterwards. The search also takes pauses, so that the server keeps answering.

To undo all four, revert the change.

## A private form answers the session that asked

When an agent needs private information, it can offer a separate form so you can provide it outside the conversation. After you submit the form, a receipt tells the agent it can continue. On 24 November that receipt started a second session even though the original session was still handling the conversation.

The server had looked for the conversation in a saved list. Slack keeps track of active conversations separately, so a missing entry in that list did not mean that nobody was there. The receipt could start a new session while the first one was still waiting for it.

The server now checks whether the request has permission to reach a session. For an eligible Slack receipt it looks up the exact channel or thread and checks that its session is alive on this machine. If it finds that session, it sends the notice there. If it finds no matching live session, the usual lookup still applies. A conversation copied from another machine cannot supply the new match. The form and the handling of the private information stay the same.

To undo the change, revert it.

## Running work is not started a second time

Sometimes an agent works for hours by itself. A small check looks every minute whether its session is still alive. If not, it starts it again, so that the work goes on.

To find the session, the check looked into a file. There it says: this conversation belongs to that session. In one case the file still held the name of an old session. The right one had been running under a new name for hours.

The check looked for the old name, found nothing and thought: it is dead. It started the work again. A few minutes later the same, and once more. Each time a new first message was typed into the session that was at work. In the end the owner got the message that the work was not running. That was wrong.

It is like calling somebody at an old telephone number and reporting them missing, although they are sitting in the next room.

Now the check also looks into the next room. Every running session carries the number of its conversation. If the file does not know a session, this number counts. If the file names a session that is gone, the entry is put right.

Two things stay in the owner's hand. If you have linked a session to another conversation, that counts more than the number. If you have removed the link, it is not set again.

If really no session is running, it is started again as before.

To undo the change, revert it.

## Usage numbers of other machines are read signed

Change class: correction — corrects: observed: since 2026-12-24 nine starts of the leading machine each gave a false notice that two other machines refuse its calls — surface: how the leading machine reads the usage numbers of the other machines

Imagine several offices of one firm. Each has a lock of its own. When one office wants to know something from another, it writes a letter and signs it. The other office knows the signature and answers. Nobody hands over a key.

One question was forgotten when this was set up. Every few minutes, and first a minute after its start, the main office asks the others how much they have used. For this question it still sent its own key along. An office with a different lock looked at the key and said no.

That had two effects. If that office kept a list of its use, the list did not arrive. And the main office wrote down: this office refuses everything we ask. That was not true, all the signed letters were answered.

Now this question is signed like the others. The other office accepts exactly this one form of it, a number that says from where on the answer should go, and nothing else.

There is one more thing. A signed answer may only be so thick. The pages with the numbers could be thicker than that. So they are now cut a little thinner, and the rest follows on the next page, as before.

Nothing else changes. If an office is on an older version, it does not know this signed question yet. Then its numbers arrive after its update. An office that keeps no list says so, and that is all.

## The weekly idea review copies our sources outside the home folder

Once a week the agent looks at a few similar projects and asks: is there an idea in there that we lack? To answer that, it needs a copy of our own sources to search in.

This review has never worked on the machine that needs it most. The copy was to be put inside the agent's own folder. On a maintainer's machine that folder is itself a copy of Instar, and a guard protects it from every program that wants to write git copies into it. The guard is right. But the review stopped there each time: 415 times since 20 November 2026.

Now the copy goes into a temporary folder outside the agent's own folder, and it is removed when the review is over. It holds only the newest state, not the whole history. We tried it with the real sources: 14 seconds, 155 megabytes, and nothing was left behind.

There was a second fault, which nobody would have seen before the first was repaired. To search by meaning, the program works through 2,500 pieces of text. It did that without a pause, and during that time the server could hardly answer anyone. Now it takes a pause after every piece, as long as the piece took.

What does not change: the review only suggests. It changes nothing by itself, and its limits on cost and time stay.
