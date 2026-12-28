# Checked work leaves the open requests, an ordered model change is carried out

**Change class:** correction — corrects: observed: on 27 December 2026 a request of the owner whose work was finished and shown to be finished stayed open in the request record, because the record measures only what a program can read; on 25 and 27 December 2026 the server refused to replace an outdated model in a conversation of the agent, although the owner had ordered that change for all of them; ordinary messages and notes could use a model call simply because they contained a name or a word such as "asked" — surface: the record of requests and its part in the daily summary and the model in the profile of a conversation and the automatic check of sources in the background

These three small changes share no file and are tested together.

A request on your list can now also close when somebody who did not do the work has opened the proof of every part. The daily summary says who checked it and that you have not confirmed it yet, and one word from you opens it again.

If you tell your agent to replace a model everywhere, it can now do that also in the conversations where only the agent works. It checks that the order is really yours, and a model chosen after your order stays.

Your agent checks in the background where a statement comes from. Until now an ordinary message could start that check only because a name stood in it. Now it starts only when the text names a source.

To undo all three, revert the change.

## A request closes by an opened proof

The agent keeps a list of everything its owner asked for. A request leaves the list when the owner says it is done, or when a program can see it: a change is released, a switch is on, a document arrived.

But much finished work cannot be seen by a program. A page looks different now. A question was answered in another conversation. Such requests stayed on the list for ever, and after some weeks nobody could tell from it what is really still owed.

Now there is a second way. A session that did not do the work opens the proof of every part of the request: a link, a pull request, or a message. It writes down what it opened and when. In the next nightly review the request closes. It does not say "the owner confirmed it". It says "checked by this session on this day, not yet confirmed".

The rules are strict. Every part must be finished, not most of them. The proof must be newer than the owner's last word about it. Whoever did the work may not check it. "Our own record says it is done" is no proof.

The owner sees on the same day what was closed this way. One word that it is not right opens it again. If the check itself was wrong, its entry is taken out, and the request stands there again with its old date.

Some requests were never tasks, but lasting rules, such as "always write short". They can now be marked as rules. A rule is never "done".

To undo the change, revert it.

## A model the owner ordered away can be replaced where only the agent writes

Models are replaced by better ones, and sometimes an owner says: everywhere you still use the old one, take the new one. That is an order for every conversation of the agent.

The server is careful with settings. Before it changes one it asks who the person of this conversation is. In a conversation where only the agent works there is no such person. So the server said no, although the owner had already said yes, once and for all. The old model stayed.

Now the server can look up the order. It knows two of them, each for one exact change: from this model to that one. It holds a fingerprint of the whole sentence, and the settings of the agent say where the sentence stands. The server goes there and checks that the owner wrote it, in their own conversation, word for word.

Then it compares dates. If the old model was chosen before the order, the order counts. If it was chosen afterwards, it stays, because somebody wanted it although the order was known.

The permission is for this one change. Whoever set the other settings of that conversation is still unknown, so they stay closed. And if somebody writes a message or changes something in the same moment, the server stops and leaves everything as it is.

It is like a note from the owner at the warehouse: replace all blue labels by green ones. The keeper may do that without calling again. The note does not open the boxes.

To undo the change, revert it.

## Automatic source checks skip text without a source mark

A reminder to call a friend can pass without a model call. If the surrounding conversation cites a source, the checker still sees it.

Ordinary messages and notes could use a model call simply because they contained a name or a word such as “asked”. In record mode, automatic checks now look for a source mark or label before asking a model to examine a message, note or memory entry.

A source mark with unusual spacing or capitalization still goes to the checker. Both supported labels count. A note includes its surrounding block, and a send includes the recent conversation supplied to the checker.

An unmarked credit in a message can now go uncounted. A skipped check creates no ledger entry and queues no retry. The daily audit still looks for missing sources in notes.

The change runs in the background. Delivery, note storage and the existing enforcement rules stay the same. Each installation uses its own attribution settings and budget. No new setting is required.

**Applied through.** When enabled, the attribution service checks source marks and labels in messages and notes, keeps a record for tracing claims, and audits notes daily for missing sources.
The attribution rule grew out of a request to trace a claim back to the conversation it came from after a note was mistaken for a standing instruction. This change preserves source checks. It does not establish that an unmarked claim is true.

To undo the change, revert it.
