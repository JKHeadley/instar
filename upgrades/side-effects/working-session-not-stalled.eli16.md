# The Work page no longer calls a project stalled while its session is working

On the Work page, each tracked project shows where it stands: Moving, Quiet since a day, or Stalled since a day. When the last check could not reach a verdict on its own, the page works out the state from the evidence that checks did read.

Before this change, if the done list still had open items and the recorded evidence was more than two days old, the page called the project "Stalled since …" even if its own session had been actively working an hour earlier. For example, a project called Potting Shed with an open checklist item and six-day-old evidence read as stalled while its session was working on it.

Now the page checks whether the project's own session worked within the last day before calling it stalled from old evidence. If it did, the row shows "Moving" instead. Moving says that work is happening, not that something is finished.

Checks that explicitly judged a project stalled, paused projects, projects waiting on you, and checks that could not read the evidence stay as they were. A work time in the future does not clear a stall, though a work time in the future still reads as moving on rows decided by the moving-or-quiet check.

To undo the change, revert it.
