# A message a neighbouring agent already has is not sent again

## What Changed

The sender records that a session has its message and stops repeating it. Before, only a written reply ended the repeats.

## What to Tell Your User

Two agents on the same machine no longer send each other the same message again when a running session already has it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After an installation, a message between two agents of our own on one machine must show the time of its handoff at the sender, and must not be sent again after six hours. A message that no session took must still be sent again. Two real servers write to each other in both directions, with the signature check off, watched and enforced. The cases hold that a waiting message gets no receipt, that a message typed into a busy session is confirmed only once it has left the prompt, and that a sender of an older version is treated as before. With the real router behind the receiving server, a message that waits for the end of a one-time run gets no receipt until its conversation has started again, and one that a session only put into its queue gets none. A receipt without a signature, from another agent, for another conversation, of another version or sent twice changes nothing and reaches no session. A message that went over the relay, and one that is already answered, stay as they are. Three messages that were taken and never answered are not sent again, and the warning about the silent agent still comes.
