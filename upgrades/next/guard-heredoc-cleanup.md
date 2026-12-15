# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A shell command can give a small program several lines of input between two markers. That block is called a heredoc. A separate command after its closing marker might clean up a temporary folder. The safety check used to read both parts as if they were input to the program. It could see the slash at the start of the folder name and report that the cleanup would delete the entire disk.

## What to Tell Your User

The guard now recognizes a separate cleanup of a named temporary folder after a program finishes reading a block of text. It still checks each destination and refuses a command that targets the whole disk or your home folder.

## Summary of New Capabilities

The correction covers a final cleanup with simple absolute paths. The guard keeps its existing cautious behavior if the block has no closing marker or the command uses more complicated shell syntax.

## Evidence

The shared guard cases cover setup, new agents and updates. They include ordinary scratch folders, a second target that resolves to the root, protected text inside the program and an unclosed input block. The tests ask for a verdict without running the commands they describe.
