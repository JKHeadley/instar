# Spend less time reopening conversation history

## What Changed

The server still lists the folder on each request. For a small file that has not changed it copies the record already in memory. It looks for old recovery copies at most once an hour in each folder while the clock moves forward.

## What to Tell Your User

Your agent can pick up a long conversation with fewer repeated reads. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The checks count file reads over two listings of 678 records and verify the cleanup boundary in separate folders. They do not measure the change in live response time. After installation compare the time spent listing records and checking recovery copies over similar periods of activity.
