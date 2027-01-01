# Instar stops retrying a local letter once delivery is confirmed

When a letter to another agent on the same computer is retried, Instar uses the same authenticated local route when available. Once the receiving server confirms the letter reached a session, Instar stops retrying it and continues waiting for an answer. A letter that is still queued remains eligible for retry. An older receiver or a lost receipt can still result in another copy within the existing retry limit.

The retry keeps the original delivery record and recognizes a receipt for the copy. A receipt may arrive before the network request finishes. If that happens, the original record still settles correctly. A receipt says that the agent received the letter in a session. A reply is still tracked separately. Reverting the change returns retry routing to its prior behavior.
