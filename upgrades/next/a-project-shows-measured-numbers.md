# Every project shows measured numbers: is it getting closer to its goal?

## What Changed

Every project has a page with its measured numbers: the result it is for, the goal, the trend, and a check that shows when a good number is not the whole truth. Grey means not measured or too old.

## What to Tell Your User

Open the Metrics page of a project from its row or its conversation. Your agent chooses the numbers with the project and writes the programs; until a project has done so, its page is grey. Once a project has its first number, one link to its page is pinned in its conversation, quietly.

## Summary of New Capabilities

`GET /work/projects/metrics` gives every project, `GET /work/projects/KEY/metrics` one: colour, value, goal, due and expected date, the days behind it and the checks. The guide tells the agent how a project names its numbers. "Is this project really making progress?" is answered from there and not from memory.

## Evidence

One program at a time, at low priority, ended after 100 seconds and after one megabyte of output. A number is read twice within the time a reading counts, sooner after a failed try. One number is answered from its own readings only, however many other projects have. The cases run with invented projects. The colour rules: no reading, an old one, a broken one, one from the future or one with too few cases is grey and never green; a missing or bad check takes the green away; standing still, turning back and being too slow each have their own word. The live half: a program that fails or prints nonsense, a source that is away for a moment, a full disk, a program linked to a place outside the agent, a restart, a second machine. The routes: the owner, a stranger, an unknown project, a switched-off agent. One case goes the whole way from the file over a real program to the answer.
