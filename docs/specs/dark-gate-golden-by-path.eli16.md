# The dark-default check stops breaking when a line is added above it

## What this is

instar has a list of settings that ship switched off (dark defaults). A lint makes sure every switched-off setting is deliberately classified, so nothing new is quietly shipped dark. The lint finds each `enabled: false` setting in the defaults file and works out its full name, such as `remoteDesktop.enabled`.

A test guards that name-finding step. A person wrote down, by hand, every switched-off setting the step should find. The test compares what the step finds with that hand-written list. It is written by hand on purpose: a list copied from the step's own output would agree with any mistake the step made.

## The problem

The hand-written list was keyed by line number: "line 64 is `notifications.selectivity.digest.enabled`". Whenever anyone added anything above those lines, every line number below shifted. That includes a comment or a setting that is switched on. The test then failed although nothing about the switched-off settings had changed. Someone had to renumber the list by hand. The test file holds over 200 lines of notes from such renumberings.

Today this happened at the worst moment. A change added a three-line setting, the shared test run of six changes went red at 14:53, and the group lost its place in line.

## What changes

The hand-written list now names the settings in the order they appear, with no line numbers. Two checks still tie it to the real file:

- every line the step points at must really contain `enabled: false`;
- the lines must run strictly downward, so no two settings share a line.

A new test makes a copy of the defaults file, adds seven harmless lines near the top, and checks that the test still passes. Then it adds a new switched-off setting and checks that the test fails and names it.

## What is kept

The list is still hand-written and must never be regenerated from the step's own output. A new, removed, renamed or reordered switched-off setting still fails the test, as it should. Only harmless insertions stop breaking it.

## Decision for the reader

Nothing to decide. One test file changes, and one revert undoes it.
