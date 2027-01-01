# Stopping the installer at a question ends calmly and saves progress

## What Changed

Pressing Ctrl+C at an interactive setup question now saves the progress ledger as needs-answers first, prints a blank line and "Setup stopped. Your progress is saved. Run the same install command again to continue.", and exits the flow cleanly. Other errors still propagate, and a failed save never prints the saved line.

## What to Tell Your User

If you press Ctrl+C during the setup questions, the installer now stops calmly, saves your place and tells you how to continue instead of printing an error trace. Nothing changes when you answer normally.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before the change, four planned cases fail on their assertions: stopping at a later question and continuing from there on the next run, stopping at the first question and being asked it again, a save that fails after the stop, and a stop in an install that was started with --restart. With the change all of them pass. The added unit cases use invented answers ("scout", "help me") to interrupt at the first question and at a later question, checking that the saved cursor stays on the interrupted question and a later run continues from there without repeating earlier questions. They also check that a failed save ("disk full") propagates without printing the saved line, and that an unexpected error ("broken stream") is still rethrown.
