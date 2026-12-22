<!-- bump: patch -->
## What Changed

The guard recognizes Codex file edits by their exact tool name. It also recognizes simple pull request reads alongside a separate clock lookup.

## What to Tell Your User

A command that appears in a test file is an example. Saving that file does not run the example. Codex sends both kinds of text in a field called command. When two command fields disagree, the guard stops the request. Otherwise it uses the tool name to recognize a file edit. It still checks commands sent to a shell, including commands that start a patch there.

An agent checking a pull request may also want to put the current time in a progress report. The shell can read the clock and insert its answer into the report. The command guard used to stop the entire request because it saw the GitHub program and a value supplied by another command. It could even say the agent had asked to merge a change when the agent had only asked to see its status.

The guard now recognizes three requests written out in full. The agent can list pull requests, view one or read its checks. It can save a list for later or read the clock separately in the same command. Each GitHub request in the text has to match one of those simple forms before the usual checks continue.

A saved instruction could select a different action from the one the agent expected. The guard still stops that form when a substitution is present. More complicated reads may still need separate commands, including requests for a field that contains the word merge. The same rule applies to new installations and to agents that receive an update.

## Summary of New Capabilities

An agent can edit tests containing command examples. It can also save a literal pull request list or check status beside a timestamp.

## Evidence

The original guard refused four ordinary reads in both copies. All 429 tests in the two focused files passed on the combined change. They covered conflicting fields in both readers, file edits, shell commands, dynamic actions, refusal logging and database command checks.
