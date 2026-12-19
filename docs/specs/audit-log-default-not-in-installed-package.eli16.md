# The safety log stays out of the installed program

**What this is about.** Instar keeps a log of risky operations, such as deleting files or rewriting git history, and of where it found each credential it used. Each log line is a small record of what happened. When nobody says where to keep the log, instar puts it in a folder inside whatever folder the program was started from.

**What went wrong.** On 19 December a part of instar was started from inside the installed copy of instar itself. Its log lines were written into the installed program's own folder. The next update then refused to install, because the installed program had an extra file it did not expect. That machine stayed on old code until someone noticed.

**What changes.** When instar notices it was started from inside an installed copy of itself, it writes the log lines to the agent's own state folder instead, or, if that is not known, to a fixed log folder in the person's home folder. Instar tries to keep each line there instead of skipping it, because the log is evidence; a line that cannot be written is still lost (see Limits). Instar says once that it did this, naming only which kind of folder, not the full path. If someone has set a log folder on purpose, that still wins. If the setting is present but empty, it now counts as not set for both logs, which already happened for one of them.

**What stays the same.** Started from anywhere else, instar writes the log where it did before, with one exception: an empty log-folder setting now counts as not set, so the credential log no longer lands as a loose file in the starting folder. Turning the log off still turns it off.

**Limits.** The check looks at the folder name, not at shortcuts (symbolic links) that could point back into the program. A log line that cannot be written at all, for example on a full disk, is still lost, as before: a lost risky-operation line prints a warning, and a lost credential line is lost silently.

**What to decide.** Nothing; this is a small fix the Chief of Staff and Ladder Operations already shaped.
