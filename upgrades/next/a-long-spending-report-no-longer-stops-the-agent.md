# A long spending report no longer stops the agent for everybody

## What Changed

When you or your agent open a long report on spend, your agent keeps answering meanwhile.

## What to Tell Your User

Open the spending reports as before. They may take a while for a long time span, but messages and other pages go on.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The two standstills were measured on 26 December 2026. The report itself takes as long as before; that it no longer holds up anything else is shown by the tests and is measured again after the installation. While the answer of the worker is held back, another request is answered. Three intervals of one question are read by exactly one worker. The same question asked twice at the same time is read once, and both get the rows. A worker that ends without an answer gives the same error as before, and the next question works again. Closing ends a running read and one that waits behind it, and nothing is started after the closing. The rows are the same as before on a real file.
