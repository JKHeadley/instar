# Record when an internal message reaches a conversation

## What Changed

Use the existing signed delivery notice to report a transcript match to the sending computer. Check a delivered message once more at expiry before archiving it.

## What to Tell Your User

The sending computer can now record that an internal message reached its destination conversation. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nine cases fail on their comparisons without the repair. One restart case cannot run to completion because it calls the new method reportTranscriptRead. That missing method provides no evidence of the original fault. The tests compare both records, count return attempts and check that a late match never types the message again.
