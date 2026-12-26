# The release smoke test waits until npm can serve every file

## What Changed

The post-publish smoke test tries the install until npm can serve every file of the new version. It starts new tries for 75 minutes.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Logs of the eight failed first tries from 23 to 26 December 2026: four ended with E404 for a package file some 15 seconds after npm had listed the version, four ended after 45 minutes. By npm's own record those four versions appeared 54.3 to 55.1 minutes after the test had started; the median is 12.0. npm 10.9.9 was asked for a version that does not exist, and its answer is recognised.
