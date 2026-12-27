# A Reply Closes The Message It Answers

An agent may send two questions in one conversation. When the answer names the second question, closing the first leaves the second looking unanswered. A later automatic check can send the second question again.

The server now keeps the reference the caller supplied and uses it to close only the matching eligible message. When no reference was supplied, it chooses one oldest eligible message from the same peer and conversation. This compatibility rule does not prove which question was answered: an answer to the newer of two questions can close the older record and stop its retry, even if that older question was not received. A reference inferred only for permission to reply is not promoted to an explicit wire reference. A reference that is invalid, unknown or already closed never falls back to another message. While the admission record is retained, it remembers the first choice, including choosing nothing, so replaying that reply reuses that choice. A named reference never falls back to the next question. An unreferenced reply can select another eligible message after its admission record has been removed, as before.

On an ordinary installation where local signature verification is explicitly off, a locally accepted reply may close the exact message on that same conversation. This is delivery accounting only; it does not prove who the sender is or grant permission to act. A failed verification does not receive this allowance.

Resending creates a fresh message number. The sending server records that number against the original question. A reply naming the copy can then close the original, subject to the same peer, conversation and admission-time bounds.

There are limits. An answer admitted again after its first accounting choice was lost can leave the record open, so optional resends or escalation may repeat it. Forwarding through a standby machine still drops the reference: if two messages are waiting, the receiver can close the oldest instead of the one named by the original reply. That forwarding path is being repaired separately. If saving a copy association fails after the send succeeds, the resend check can undercount successful sends and send another copy. The admission choice and outgoing record are written to separate files. A stop between those writes can leave the chosen message waiting until the same reply is admitted again; it never selects a different message. None of these cases counts as proof that a peer failed.

To undo the change, revert it.
