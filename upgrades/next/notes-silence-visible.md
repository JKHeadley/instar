# When an agent's notes about its work stop coming, its own record says so within about an hour

## What Changed

Count a call without an answer as refused, with its kind. Write one line into the local evidence record when conversations have grown for an hour without a new note, and one when notes come again. Show when the last note was written.

## What to Tell Your User

Your agent notices by itself when its notes about running work stop, and writes it into its own record. You don't need to do anything.

## Summary of New Capabilities

GET /context-budget/metrics also shows, under layerUpdate, when the last note was written (lastNoteAt) and since when notes are missing (silentSince). Its daily counts show refused calls by kind.

## Evidence

Without the change, fourteen planned comparisons fail: refused calls count as answered, a refused reading uses up the text it should have read, and a silence leaves no line. Three more planned cases stop earlier, because they ask for the time of the last note, which only the change brings. They count as not run and prove nothing about the old behaviour. The cases use invented conversations and a clock of their own. They cover an allowance that is used up, a quiet night without work, two hours of silence with one line, a restart in the middle, an old counter file, and a conversation that must not be named. Two cases read the saved line: one where every call was answered, one with a refused call among answered ones. One more covers an hour of plain talk with nothing to read.
