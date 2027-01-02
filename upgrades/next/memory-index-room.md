# The memory clean-up also looks after the index that Claude Code loads at the start

## What Changed

Add one step to the memory clean-up: measure the second index and make room before its end is cut off. In two built-in jobs, name the part of MEMORY.md that an export keeps.

## What to Tell Your User

Your agent checks that its most important notes still fit into what it reads at the start of a session. You don't need to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, three planned comparisons fail: the clean-up text holds no measurement of the index, and neither of the two jobs names the part of MEMORY.md that an export keeps. The cases run the shipped measuring command in an empty folder and on an invented index with letters of more than one byte. They install the texts fresh, update an installed copy twice and keep an added line and a changed skill. For jobs.json they show that the shipped old prompt is renewed and a changed one stays. No case lets an agent clean up an index, because that needs a model. Ten trials outside the tests did, each in an empty folder with an invented index beyond a limit. In six, finished lines had to go: all were copied first, and every rule stood in the visible part afterwards. In four there was no finished line: the agents shortened lines whose detail stood in the linked file, and every line kept its link.
