# Large files are checked and a stopped setup ends calmly

**Change class:** correction — corrects: observed: Two checks before each commit read staged files and the list of their names with the standard limit of one megabyte. What was larger was skipped without a word.; Ctrl+C at a question of the installer printed an error with its whole trace. — surface: the two check scripts that run before a commit and the questions of the installer

These two small changes share no file and are tested together.

A guard at the gate looked into every bag, but bags over a certain size were waved through because they did not fit on the table. Now there is a larger table. And if a bag cannot be opened, the guard says so and does not wave it through.

Somebody puts down a form half filled in. Until now the clerk shouted and the form was nowhere to be seen. Now the clerk puts it in the drawer and says: it is kept, come back whenever you like and we go on at the same line.

To undo both, revert the change.

## Pre-commit checks now read large files instead of skipping them

Before code is committed to Instar, automatic pre-commit checks inspect the staged changes. The Rule 3 coverage check looks for code that reads external services or terminal screens without a rationale comment and a registry entry or canary test. The end-to-end pairing check makes sure server changes are paired with an end-to-end test.

Until now, those checks read git output with a default one-megabyte cap. If a staged source file grew past one megabyte, the Rule 3 coverage check failed to read it, quietly skipped it, and let the commit pass unchecked. If a commit staged enough paths that the file list passed one megabyte, both checks treated the list as empty and passed silently.

Both checks now allow up to thirty-two megabytes when reading staged file lists and file contents. In the Rule 3 coverage check, a read failure now prints an error and stops the commit instead of letting it pass unchecked. Deleted files are filtered out of the staged list before reading, so commits that delete files keep passing.

The large server command file that was previously skipped now has its rationale comment and its row in the registry, so future commits to it pass. A test runs the check on that real file. Nothing about how a running agent behaves changes.

To undo the change, revert it.

## Stopping the installer at a question ends calmly and saves progress

While setting up a new agent, the installer asks a few questions such as a name, a purpose and your consent before installing anything.

Until now, pressing Ctrl+C at one of those questions printed a raw AbortError and a stack trace. That looked like a broken install and left you guessing whether your earlier answers were kept.

Now, pressing Ctrl+C at a setup question saves your progress first and prints one calm line: "Setup stopped. Your progress is saved. Run the same install command again to continue." If saving fails, that line is not printed and the save error is shown instead. An install that was started with --restart says how to continue without that option, because repeating it would begin anew.

The next time you continue setup, it picks up at the question where you stopped without asking earlier answered questions again.

To undo the change, revert it.
