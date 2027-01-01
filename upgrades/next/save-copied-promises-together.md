# Computers save small changes to copied promises together

## What Changed

Show incoming changes in memory immediately. Save ordinary changes together every half hour when needed, and save any that remain when the server stops. Leave out indentation when writing the file. If the computer holding the copy crashes while the original computer is offline, up to the last half hour of changes can be missing from the copy until the original reconnects. The same applies if shutdown is cut short before the server can save. On first contact only the first page of a long list is saved immediately. If disk writes keep failing, the file can stay older for longer.

## What to Tell Your User

Your agent sees incoming changes to promises immediately and saves them together. You do not need to change anything. If the computer holding the copy crashes while the original computer is offline, up to the last half hour of changes can be missing from the copy until the original reconnects. The same applies if shutdown is cut short before the server can save. On first contact only the first page of a long list is saved immediately. If disk writes keep failing, the file can stay older for longer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, six planned cases fail. A burst rewrites the file repeatedly and the first page includes indentation. A failed first save leaves the copy invisible and a timed failure gets no warning or retry. The restart and shutdown cases find the later position already on disk before the scheduled save. The cases use invented promises, a controlled clock and failed file replacements. They reopen the file during a rebuild, fetch missing changes from the saved position and compare the list before and after server shutdown. The amount of disk writing saved remains to be measured after installation.
