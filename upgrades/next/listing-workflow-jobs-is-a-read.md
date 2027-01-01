# Listing the jobs of a workflow run needs no approval

## What Changed

Looking up the jobs of a workflow run is now treated as a read, in both spellings the GitHub connector uses. Every action on a workflow run is checked as before.

## What to Tell Your User

Your agent can now look at the jobs of an automated check without asking you. Starting, repeating or stopping a check still needs your approval as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before the change four planned cases fail on their assertions: the shared list, both spellings of the lookup, and the HTTP case that expects no request and no message. All four pass with the change. Seven neighbouring names were tried beside it: starting, repeating and cancelling a run, a longer name that begins the same way, a different lookup of the run, and the same name from another service. Each of them still asks. The hook was generated and executed with the same names.
