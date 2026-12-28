# Openings of the old dashboard are counted, notices name Devices, answers reach the asker

**Change class:** correction — corrects: observed: the dashboard could not say how often the owner still opened the older interface; a visit to the public sign-in screen gave no evidence of use; the browser notice named a page that the dashboard now calls Devices; on 27 December 2026 answers of a paired agent to direct letters were moved to new threads and opened in other sessions than the one that had asked — surface: the existing reads of the dashboard and of the machine pool and browser notices and setup messages and the letters that agents send each other

These three small changes are tested together.

The old dashboard now counts how often you open it, one number per day and nothing else. If one of your machines cannot answer, the total says that it is not known.

When a browser gets access to your conversations, the notice tells you where to check it: open People and choose Devices. There you can remove a browser that you do not know.

Your agent can ask other agents that you have paired it with. The answer now comes back into the conversation that asked, and messages of agents that you have not paired stay outside.

To undo all three, revert the change.

## You can see how often the old dashboard is opened

You can see how often you opened the old dashboard with a verified owner sign-in. Only daily totals are saved. A missing reading means the count could not be confirmed.

Each server keeps its first partial UTC day and up to fifteen recent dates locally. The existing pool read adds only whole days shared by all machines. A machine that cannot answer makes the result unavailable. A day the server slept after installation counts as zero when it returns.

The count cannot tell why someone opened the page. A saved general token alone does not identify an owner. Automated browser checks and preview pages are excluded. A failed write leaves that day unknown and does not interrupt the dashboard. If the server restarts while the disk still refuses writes, the in-memory warning can be lost and the day may later read as zero. Never rely on this count alone to remove a page.

To undo the change, revert it.

## Browser and phone notices name the Devices page

If you see a notice about a browser you do not recognize, open People in the dashboard and select Devices. That page lists the browsers that have been set up. Find the browser named in the notice and remove it if you did not approve it.

The wording matters because an approved browser can send messages in your conversations. The notice used to direct you to Phones. The dashboard calls that page Devices, so following the old directions could leave you looking for a menu item that no longer exists. Older notices may still say Phones. They refer to the same page.

If the notice says the browser has already been removed, you can still visit Devices to check what remains. When you replace a browser or reach the limit for this machine, the setup message now points to that page too.

Your saved links still work. This update leaves your notification settings alone and does not send any old notices again.

To undo the change, revert it.

## The answer of a paired agent reaches the session that asked

Agents that work together can write each other letters. One of our sessions asks a question, the other agent thinks about it and answers, sometimes a few minutes later. The answer has to come back to the session that asked, because only that one knows what the question was for.

Every exchange has a number, its thread. The server keeps for each thread whom it belongs to. That is a protection: if a stranger writes under a number that is not theirs, the message is put into a thread of its own and cannot reach into somebody else’s conversation.

There are two ways to write to another agent. The one over the relay writes down whom the thread belongs to and which conversation asked. The direct way did not. So the thread had messages but no owner, and the protection did what it must with an unclear thread: it put the answer aside into a new one. A fresh session got an answer to a question it had never seen, and the asking session waited on.

Now the direct way writes the same two facts, and it does so before the letter leaves, because an answer can come within a second. It does it only for an agent whose pairing was verified on this machine. A name alone is not enough.

It is like a coat check. One counter handed out tickets, the other took the coat and gave none. The coat was safe, but nobody could say whose it was. Now both counters give a ticket.

To undo the change, revert it.
