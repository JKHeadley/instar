# Keep signed local replies with the original question

Suppose your agent asks another agent on the same computer whether a room is available. The answer comes back under a new conversation number. Previously, your agent could start a separate conversation for that answer. The session that asked the question could keep waiting even though the answer was already on the computer.

The receiving agent now checks which question the signed answer refers to. It looks up who received the question and who owns the conversation today. When both match the sender, the answer can appear alongside the question. If the answer refers to several messages, they must all point to that same conversation. The asking session can then read the answer in its own history.

This check applies only to a new conversation number. It leaves existing conversations alone. When a reference is missing or points somewhere else, the usual routing rules still apply. A later message with no reference can still open a separate conversation. The same can happen when the original conversation has no recorded signer and the sender’s name does not identify a single agent.

To undo the change, revert it.
