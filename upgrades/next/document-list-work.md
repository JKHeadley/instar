# The document list needs less processing

## What Changed

Read each set of rows once, order candidates by recent activity and stop after two hundred permitted matches.

## What to Tell Your User

The document list can open faster on an agent with many documents. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On copied data with simulated readers, median processor time for the full list fell from 462 to 136 milliseconds. All 24 comparisons returned the same rows in the same order. Most savings came from rebuilding fewer documents. Opening the document list could hold up other requests while the server rebuilt documents beyond the end of the list.
