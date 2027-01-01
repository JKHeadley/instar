# Pages and apps no longer wait while the usage report is being worked out

Your agent writes down every model call it makes, so that you can see what each part of it costs. A page and some regular checks ask for a report over these calls, often over many days.

Until now the server added all of that up by itself. While it did so, everything else had to wait: a message, a page or a tap could take a few seconds longer for no visible reason.

Now a helper beside the server adds it up. The server goes on answering and takes over the finished numbers. They are the same numbers as before. If two places ask for the same period at once, the work is done once.

If the helper cannot answer, the server works the report out by itself, as before. Nothing is deleted or moved, and there is nothing to set.

To undo the change, revert it.
