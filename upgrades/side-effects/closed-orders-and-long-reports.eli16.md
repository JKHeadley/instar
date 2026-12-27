# Closed orders are named, long reports stop nobody, saved files are whole

**Change class:** correction — corrects: observed: found by reading the code on 26 December 2026, no case counted: a letter with a due date that is sent again word for word after its order was delivered or withdrawn is answered as if an order stood; on 26 December 2026 a reading of the code and a trial on the main branch showed that a write which takes only a part is not noticed, and that the cut file replaces the good one; on 26 December 2026 a report on spend by account held the whole server still for 29 seconds, and a report on use by project held it for 7 seconds — surface: the answer of POST /messages/send and the shared step that saves a whole file, and the four places that save the record of a long run and the reports on spend by account, on accounts that do not match, and on use by project

These three small changes are tested together. They touch one common file, in different places.

When one session of your agent gave another the same task twice, the second answer could name a task that was already finished, and the agent waited for nothing. Now the answer says that the task is closed. If the task is still open, sending it twice still leads to one task only.

Your agent keeps its records in files. When it saved one while the disk was nearly full, the file could have been cut in half without any error. Now a file is saved completely, or the old one stays and the error is reported. We have never seen it happen, and you have nothing to do.

Opening a long report on what your agent has spent no longer makes the agent stand still. Before, the program added up all entries on the same thread that also takes your messages, and everything could stop for up to half a minute. Now a helper beside the program does the adding, and your agent keeps answering.

To undo all three, revert the change.

## A repeated letter says when its order was closed before

Sessions of an agent can write letters to each other. A letter with a due date is also an order: the other session owes the work, and if it is late, the sender hears of it.

If the same letter is sent twice, for example because the first answer got lost, there is still only one order. That is right. But the server also gave the same answer when the first order was long finished. It said "order recorded" and named the old one. The sender believed that somebody was working on it, and nobody was.

Now the answer is honest: this letter made an order before, that order is finished, change the text or the date if you want a new one.

Nothing else about the letter changes. It still arrives, and a letter that is sent twice while its order is open still leads to one order only.

To undo the change, revert it.

## A saved file is complete, or the old one stays

Imagine you copy a page of your diary onto a new sheet. When the copy is ready, you throw the old sheet away.

That is a careful way to do it. If you spill ink on the new sheet, you still have the old one.

But there was a mistake in this way of working. The helper who copied the page wrote as much as the pen had ink for. Sometimes the pen ran dry after one line. The helper said "I have written one line", but nobody listened. The old sheet went into the bin, and only one line of the diary was left.

It has never happened as far as we know, because the pen is nearly always full. But a diary is too important for "nearly always".

Now the helper goes on writing until the whole page is there. If the pen is empty and there is no other one, the helper says so loudly, and the old sheet stays where it is.

One more thing was put right. When somebody calls "everybody stop!", each helper notes it on their own sheet. If one of them cannot write it down, the others now still do, and the big stop sign goes up in any case.

To undo the change, revert it.

## A long spending report no longer stops the agent for everybody

Your agent keeps a book about what its work costs. When you ask for a report, the program adds up the entries of the time you want to see.

It did this adding on the same thread that also receives your messages and shows your pages. A program has only one such thread. While it adds, nothing else happens.

With a short book nobody notices. With a long one, everything stood still for half a minute because somebody had opened one report. It looked as if the agent had gone away.

Now a helper beside the program does the adding. It may only read the book. When it is done it hands over the rows, and the report appears as before. In the meantime the program answers everybody else.

If two people ask for the same report at the same time, the helper adds once and both get the result. If the helper fails, the report says so with the same error as before; it is not secretly done on the old way, because that would bring the standstill back.

To undo the change, revert it.
