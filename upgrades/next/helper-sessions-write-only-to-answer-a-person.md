# A helper session writes in its own conversation only to answer a person

## What Changed

Conversations of helper sessions stay quiet. If you write there, you are answered there as always.

## What to Tell Your User

Nothing. If a conversation of a helper should be quiet, say so to your agent; it puts the conversation on the list.

## Summary of New Capabilities

A conversation of a helper session can be listed in the settings under `monitoring.autonomousHeartbeat.helperTopics`; there a session writes only to answer a person, and reports what is finished or blocked to the named session.

## Evidence

To be looked at after the installation: the lines a day in the listed conversations, before and after, over two days. Right is: only answers to a person, and no message of a person without an answer. The real function that starts a session for a conversation is run with a list, with a list for another conversation, with an empty list and with broken settings: only the first gives the new text, the others give the usual text word for word. Both hooks are run as programs with the same four cases, and with a name that holds shell signs: it is not used and not executed. The new text names the session for what is finished or blocked and still holds the command for an answer to a person. The check of running runs does not ask in a listed conversation and still asks in every other one.
