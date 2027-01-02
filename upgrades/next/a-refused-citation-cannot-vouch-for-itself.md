# Repeating a refused citation no longer makes it count as a known source

## What Changed

The source check now uses the recorded verdict to decide which references to remember. Delivery alone gives a citation no weight. Saved copies of sources still count independently.

## What to Tell Your User

If the agent repeats a missing citation, its earlier refusal no longer helps it pass. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the repair, two planned cases fail on the second check. A missing citation passes when the note check only records. A missing citation in an outgoing message also passes when a fresh checker reads the earlier refusal from disk. The note case checks the saved refusal with enforcement off. The message case opens the same history with a fresh checker. A separate case removes the saved copy and empties the message log after a successful lookup. It expects an unconfirmed pass when the source can no longer be verified. It does not simulate a computer that cannot be reached.
