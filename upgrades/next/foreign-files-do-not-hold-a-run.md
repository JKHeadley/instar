# Files another conversation made no longer hold back a finished run

## What Changed

An autonomous run is no longer held back by documents or scripts that another conversation has made with the file tools.

## What to Tell Your User

Nothing to do. The proof begins with the first file written after the update; runs that are already going are checked as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Real git checkouts with made-up files, and the real routes from the tool event to the answer. No real run was looked at. Twenty-six new cases, eight of which fail without the change: an open file and a commit of another conversation, a commit followed by a change, two other conversations, many foreign files beside one own file, linked and relative paths, a restart of the server, and the whole way through the routes. The others hold before and after: whenever the check cannot tell, the file is counted.
