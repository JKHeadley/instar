# The release job runs on a Node version the package supports

## What Changed

The job that publishes an ordinary release runs on Node 24 and checks that npm is 11.5.1 or newer. The stored key is still used.

## What to Tell Your User

None. This is an internal change.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read and measured on 26 December 2026. The hosted runner's Node 24.22.3 brings npm 11.19.1. On that Node, the installation of the dependencies and all four unit test groups passed on the same kind of runner. better-sqlite3 12.8.0 has a ready part for Node 24 on Linux. In the source of npm 11.19.1 a missing or not matching connection leads back to the stored key, so releases go on as today. The steps of the release job before the publishing were tried once on a Mac on 26 December 2026, on the source of a release that already existed, with Node 20.20.2 (npm 10.8.2) and with Node 24.22.3 (npm 11.19.1): installation, build, the check of the Mac program, the release notes, the version number, the upgrade guide, the full check before publishing and the list of the package. All steps passed on both. Both packages hold the same 11,176 files, and none differs in size. Not shown by this: the publishing itself, the Linux runner, and the signed Mac program, which the real job gets from another job and the trial built unsigned. A first try stopped at the check of the Mac program on both versions alike, because the trial had built it for one chip only. Eight of the nine cases fail without the change: the Node version, the place of the check, and the check itself with six made-up npm versions. Three are too old and stop the job, three are new enough and let it go on. The ninth passes with and without the change on purpose: the stored key stays with the release step, and only there.
