# The last words of a job are found whatever its folder is called

When Claude Code works in a folder, it keeps a record of the talk. It stores that record in a place named after the folder. A path has signs that do not fit into a name, so Claude Code swaps each of them for a hyphen: the slash, the dot, the underscore, the space, and every other sign that is not a letter or a digit.

The server of the agent needs this record. When a scheduled job ends, it opens the record and takes out the last words. These may say that all is well, or ask a person for attention, or hand work to the next run.

To find the record, the server has to build the same name. But it swapped only the slash and the dot. For most folders that was enough. If a folder was called my_project, the server looked for a place that does not exist. It found nothing, and the last words of the job were lost without a sound.

It is like a letter box with a name on it that is spelled a little differently. The letter is there, but nobody opens that box.

Now the server swaps the same signs as Claude Code. Folders without special signs get exactly the same name as before, so nothing changes for them. Some tests built the name by the old rule and were corrected too.

To undo the change, revert it.
