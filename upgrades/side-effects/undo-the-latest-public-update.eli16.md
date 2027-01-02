# The release team can undo the latest public update the same day

When you install Instar without choosing a version, the package registry offers the version marked “latest”. If a problem comes to light just after that mark moves, the release team can now put it back the same day.

Suppose the team moves the mark from one release to another and then discovers that the new release fails to start. The workflow remembers which release it replaced. The team can ask for that exact release again, even if there were other releases in between.

Once the registry shows the restored version, new installations that follow “latest” get it. An agent that already took the update keeps its installed version. Moving the mark back does not repair that installation.

The step back works once and only to the release that the latest move names. Going forward again on the same day stays refused, as before.

To undo the change, revert it.
