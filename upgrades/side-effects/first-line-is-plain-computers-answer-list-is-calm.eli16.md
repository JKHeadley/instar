# The first line says what was seen, paired computers answer, a sign-in repair does not flicker

**Change class:** correction — corrects: observed: the first line to a person who waits sometimes came after our own first words, the safeguards view missed a paired computer with a working address, and an automatic sign-in repair appeared as a question for seconds — surface: the first line while a person waits, the status of paired computers, and the list of things that need the owner

These three small changes are tested together.

When you write and the answer takes a moment, you get a short first line. Now it says whether your message arrived, or that it has not been picked up yet and is being checked. If you write again while you wait, the same line is not repeated.

When you look at the safeguards of your paired computers, a computer that is reached at a local address now appears too, even if it has no tunnel. You do not need to pair it again.

Suppose a computer repairs its own sign-in and loses its connection for a moment. The list no longer shows that repair as a question to you. If a new answer needs your approval, it is on the list at once.

To undo all three, revert the change.

## The first line while a person waits says only what was seen of the message

You drop a letter into the box of an office and wait at the counter. After a moment somebody comes out and says: my colleague is moving papers from left to right. That is true, and it does not help you. You wanted to know whether the letter was read.

It gets odder when the colleague has already waved at you and said: I am on it. A little later the other person still comes out and tells you about the papers, because it took them so long to find the words.

Now the one at the counter looks at two things only. Was your letter handed to the colleague? And is it gone from the tray? If both are true, you hear: your letter arrived, the answer comes here. If it still lies in the tray, you hear exactly that, and that somebody is looking after it. If the tray cannot be seen from the counter, you hear only: your letter is here, I am checking.

Ask again, and you do not get the same sentence twice. And once the colleague has spoken to you, the person at the counter stays silent.

To undo the change, revert it.

## Paired computers are reached at their registered addresses

Suppose two computers already work together. One has an address on the local network but has never had a tunnel address. You can reach it on that network, yet the page listing safeguards may say it has no address. If you answer a notice from that computer, the answer may stay in the queue.

The page now looks up the addresses the computer has registered. When a connection fails, a read can try another kind of connection within the same time limit. If neither works, the page cannot tell you what is on that computer. An unavailable passkey check does not mean there are no passkeys.

An answer needs more care. The computer may have received your answer even if its reply was lost. In that case the sender leaves the answer in the existing queue and does not immediately send another copy to a second address. A later queue attempt can still occur.

You do not need to pair the computers again. The same people can approve changes as before.

To undo the change, revert it.

## Automatic sign-in repairs stay off the list during brief connection gaps

Suppose a computer usually repairs its own sign-in. If it briefly loses its connection, the list shows which check could not finish. A new answer that requires your approval puts the request on the list immediately.

An automatic sign-in repair could appear as a request for help and disappear again seconds later when a computer briefly stopped answering. For a computer named in a repair notice, the list remembers when its accounts and settings last confirmed automatic repair. The list names computers whose accounts it could not check.

The last complete answer counts for up to thirty minutes. A failed read never extends that time. Every computer in a shared notice must qualify. If one needs help or has no confirmed answer, the notice stays visible. The list does not change sign-in settings, attempt a repair or store account details. Other kinds of notices follow their existing rules.

Each server keeps only a computer identifier and confirmation time in memory. A restart clears that information. The next complete read can confirm automatic repair again. The existing permissions and ownership checks still apply.

The checks cover fresh answers, repeated gaps, expiry and a request for help that arrives while an older read is still running. They also cover a new confirmation when the attention list cannot be read.

To undo the change, revert it.
