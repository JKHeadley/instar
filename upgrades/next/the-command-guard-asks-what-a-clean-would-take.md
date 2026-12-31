# The command guard asks what a clean would take, and a silent server is no refusal

## What Changed

A clean goes on in the session's own work copy when everything it would remove is named in the command or is build output. A dry run always goes on. A clean that would take another file Git has never saved is refused, and the refusal says how many there are and that naming the files is the way. A deployment, a push or a publication goes on when the local server gives no answer at all; the agent is told that the check did not run and to look at the project and destination itself. Each line of the two records of the guard also names the call and the session it came from, so that a wrong refusal can be looked up later; the command itself is not added. And a script that gives the execute method of a database a second name and calls it by that name is judged like the direct call; the version before this one let it go on.

## What to Tell Your User

Your agent is stopped less often when it tidies its own work copy, and it can deploy while its own server is restarting. A clean can delete unsaved files if the command names them or their folder, or if the guard recognizes them as build output. Other unsaved files stay protected.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change exactly 18 cases of the changed tests fail: eleven for a clean, two for the record, two for the deployment check, one for its new notice and two for a database call under a second name. A clean is refused if it would remove an unsaved item that is neither explicitly named as a file or folder nor recognized as build output. The guard was run as a program on every case, as text only: no clean was carried out and nothing was deployed. The work copies are real small ones, with a new source file beside build output, with another Git copy inside, and one that belongs to another session. The server in the deployment cases refuses, stays silent, drops the line or is switched off.
