## What Changed

The agent server and the boot beacon can report the port they actually bound. Three tests now start them on any free port and read it back, instead of reserving a port and binding it later.

## What to Tell Your User

Nothing they will notice; a cause of rare test failures on busy test machines is removed.

## Summary of New Capabilities

None to configure.

## Evidence

The focused screen of this change on the Studio is named in the pull request description.
