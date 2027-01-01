# The daily review of open requests writes one line for the progress board after each pass

## What Changed

The progress board can now count how often the daily review of your requests finished and how often it failed.

## What to Tell Your User

Your agent can tell you from a record whether this review runs every day. Whether its judgments are right is still checked by hand.

## Summary of New Capabilities

None for the person. The agent can now read from its progress board how often the review finished.

## Evidence

One short line for each pass. The file is rotated at 16 MiB with four older parts. No model call, no new timer and no network. The cases run the real review with invented requests: a full pass that works, a full pass that fails, a light pass, and a pass during which the line cannot be written. Two more run through the real routes and on a started server and read the file itself. All six fail without the change. Two of them, through the routes and on the server, stop there because the file does not exist. That is the fault itself. The others find no line.
