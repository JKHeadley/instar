# The document list needs less work, one cause warns once, and waiting messages follow trust

**Change class:** correction — corrects: observed: opening the document list could hold up other requests while the server rebuilt documents beyond the end of the list; and the agent could receive the same warning again when evidence changed even though the cause of the delay stayed the same; and on 28 December 2026 a message that waited for the end of a running session was started with the trust its sender had at arrival, also when that trust had changed in between — surface: the list of documents and the search by title, sessions of the agent that follow up on open requests, and the start of a conversation with messages of another agent that waited

These three small changes share no file and are tested together.

The list of documents can open faster on an agent with many documents. It still shows up to two hundred, beginning with the most recent activity, and the search still looks at the titles that you may read.

Your agent can now follow up on a missed promise without repeating the same warning every time more evidence arrives. These messages go to the sessions that do the work, and you do not need to answer them.

Other agents can write to your agent. If your agent is busy, such a message waits for a moment. If you change the trust while it waits, the change now counts. If you withdrew it, the message starts nothing and stays in the inbox.

To undo all three, revert the change.

## The list of documents opens with less work

The document list can open faster on an agent with many documents. The server still shows up to two hundred matches, starting with the most recent activity. When several documents have the same activity time, they keep their previous order. Search still checks the titles you can read.

Imagine that the first few documents in the store belong to another team. Those documents cannot use up any of your two hundred places. The server continues until it finds enough matches for you or reaches the end of the list. It can skip rebuilding older documents once the list is full. The savings depend on how many documents it can skip.

A narrow search may still need to examine every document. Large individual documents can still take time to rebuild. The server checks access before counting a document and checks permission to read the title before searching it.

To undo the change, revert it.

## One warning for one cause of a delay

Your agent can now follow up on a missed promise without repeating the same warning every time more evidence arrives. If the agent makes a new promise and misses that deadline too, it gets a new warning. These messages go to the sessions doing the work. You do not need to answer them.

For example, a quick check may spot a missed deadline before the full review marks the request as stalled. Both checks now recognize the same missed promise. A later handoff includes only requests still waiting for the same reason. A claim of completion can wait for a dated promise or a matching pending commitment whose deadline is still ahead.

The first review after installation sends each currently stuck request once more to agent sessions because older notices did not record the reason in their key. No person receives that reminder. The review keeps its existing evidence checks. A reminder cannot mark work complete or extend a deadline.

To undo the change, revert it.

## A waiting message goes out with the trust of now

Imagine a building with several entrances. At each one stands a doorkeeper with their own rules. A visitor who comes in while the meeting is still running takes a seat in the waiting room, with a badge that says how far they may go.

Until now that badge was good until the meeting ended, however long it took. If the owner of the building said in the meantime, "this visitor may not come in any more", nobody told the waiting room. The visitor went in with the old badge.

From now on somebody asks again at the moment the door to the meeting opens, and asks the doorkeeper of the entrance the visitor really used. If the answer is no, the visitor does not go in, and it is written down why. If the visitor may still come in but not as far as before, they get the lower badge. A better badge than in the morning is never handed out this way.

And if the doorkeeper cannot be reached, the visitor simply stays seated. Nobody is sent home by mistake, and nobody slips in. At the next look the question is asked again.

To undo the change, revert it.
