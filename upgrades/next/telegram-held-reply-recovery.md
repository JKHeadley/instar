# Retry waiting Telegram replies when this computer can send again

## What Changed

Check waiting replies on the first recovery tick after this computer regains permission to send. Preserve the short retries while permission is still unsettled.

## What to Tell Your User

You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Compare the first return of permission with the recorded send and check the delivery receipt for a second copy. An answer could wait more than nine minutes because checks made while no computer could send used up the short retries.
