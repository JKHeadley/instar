# Release job isolation: starting, publishing and offering a release are three jobs

## What Changed

The release workflow starts, publishes and offers a release in three separate jobs. The version you install is the same.

## What to Tell Your User

Nothing changes for you. New versions are packed, tried and published as before; the three tasks are only separated from each other. If the separate start does not succeed, your machines simply take the version from npm a little later.

## Summary of New Capabilities

None. The same release steps stand in separate jobs.

## Evidence

The second job starts beside the release and waits for the packed file, so its install runs while npm takes the file. In 99 clean installs of our versions on an empty machine the install took 16 seconds in the middle and 20 at the longest, the start 2 at the longest; the limits are 70 and 20 seconds. The third job needs a machine of its own, about 6 to 19 seconds in the runs of 29 December 2026, before it signs; its limit is 2 minutes. The file was packed 187 seconds after the start of the release at the latest, in 103 releases; the wait ends after ten minutes. In a trial on 29 December 2026 with a small invented package the third job was through 16 seconds after the publishing job. The cases read the real workflow: only one job starts the packed release, it can only read, and it fills no cache. The third job installs nothing, stands behind the other two, and runs only in the attempt that published. With invented files: a file with another sum is refused, a file that was not started is refused, the wait ends when the file is there, when the release job ended without one, and in any case after ten minutes. The same three jobs also ran as a workflow with an invented package that publishes and signs nothing: a good package reached the third job, one that does not start and a missing one did not, and the second job was refused when it tried to fill a cache.
