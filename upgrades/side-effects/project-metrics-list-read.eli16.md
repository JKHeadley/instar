# Read progress once per project metrics list

The project metrics page can now open faster and leave the agent more time to handle messages. The server used to read the same progress history again for each project that had measurements. It now reads that history once while preparing a list. Each project still gets its own milestones, dates and results.

The same improvement applies when another computer asks which projects have measurements here. That answer includes paused projects with local measurements. The overview you open still leaves paused projects out. A project without a measurement definition can appear on the overview without making the server read the history.

The server discards the shared copy when it finishes building the list. Opening the page again reads the current history, so a change to a milestone can appear on the next visit. A task that starts while the list is being built and reads later gets a fresh copy too.

The change saves repeated reads. Calculating the result for each project still takes time. The existing access checks and the choice of projects on each computer stay in place.

To undo the change, revert it.
