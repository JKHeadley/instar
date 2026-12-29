# The list of projects reads its journal once, and an empty sorting run is no failure

**Change class:** correction — corrects: observed: on 28 December 2026 opening the list of projects could pause other requests for about a second, because the server read the same journal again for each project that shows a measurement, and on 28 December 2026 the job that sorts reports ended every run as a failure when no report carried an agreement to be read, though nothing was wrong — surface: the list of projects, and the scheduled job that sorts reports

These two small changes share no file and are tested together.

Your agent keeps a list of its projects. To build it, the server read the same journal again for every project, and while it did that nothing else was answered. Now it reads the journal once for the whole list. The list shows the same as before, and the rest of the app waits less.

Your agent reads a report only if the person who sent it has agreed. When no such report is there, the sorting now simply ends and says why in a short note. Before, it reported a failure each time, although nothing was wrong. A real fault, for example a group whose source is missing, is still reported.

To undo both, revert the change.

## The list of projects reads the journal once

Imagine opening a gardening notebook to see how the tomatoes and beans are doing. The dates for both are in the same diary. Reading that diary from the beginning twice gives you the information you need, but everyone waiting to use the notebook has to wait longer.

The project list had the same problem. Each project with a progress measure asked the server to read the same records from disk. While the server was doing those reads, even a person opening an unrelated conversation could have to wait.

The server now reads those records when the first project needs them. It uses that same copy to work out the dates for the other projects on the list. The tomatoes still get their own dates and the beans still get theirs. A person who cannot see the projects still sees an empty list.

The next time the server builds the list, it starts with a fresh copy. Opening a single project also checks the records again. There is nothing to turn on. A busy server can still take time to open the diary the first time.

To undo the change, revert it.

## A sorting run without an agreed report is no failure

Your agent can sort the reports that people send. A model may read a report only if the person who sent it has agreed. Without an agreement nothing is read.

That worked. But the run that found no agreement called itself a failure, and a failed job rings. So the job rang again and again, although nothing was wrong, until somebody switched it off.

Now such a run ends as an empty run. It keeps a short note that says why nothing was read. A real fault, for example a group whose source is missing, still counts as a failure.

Nothing else changes. What was skipped comes up again after a day. If somebody has agreed by then, that report can be read. If nobody has, the run is empty once more, and nobody is called for it.

To undo the change, revert it.
