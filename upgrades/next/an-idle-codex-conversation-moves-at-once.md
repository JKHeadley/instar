# An idle Codex conversation moves to another computer without waiting half a minute

## What Changed

While a move waits, a Codex conversation now counts as idle when two things are certain: its screen shows an empty input field and no answer in progress, and besides its own listener no program runs under it. What the listener itself started still counts as work, and so does a command that only mentions the name of the listener. Right before the close both are read again from the live system. If a command has started in between, the close is refused and the conversation stays where it is. If the programs or the screen cannot be read, the conversation counts as busy. After thirty seconds a move that a person asked for goes through as before, with one notice.

## What to Tell Your User

An idle Codex conversation now moves to another of your computers at once, without the half minute of waiting and without a notice that something may have been interrupted.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: an idle Codex conversation moves without the half minute and without the notice, and one with a running command still waits and gives its one notice. Three cases are red without the change, each on an assertion: an idle conversation moves on the first look, is closed once and gives no notice; a command that starts between the last look and the close keeps the conversation; and programs or a screen that cannot be read keep it as well. Two more cases hold what must stay and are green with and without the change: a command under the listener makes the move wait thirty seconds and gives one notice, and an idle Claude window without a record stays quiet. The edited test file ran once more on Linux at GitHub. Before the change was carried onto this release, one wide run at GitHub on Linux went through 1162 test files with it, and no case failed. The own lines have not changed since.
