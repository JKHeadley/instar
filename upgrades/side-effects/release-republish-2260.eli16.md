# Republishing the 1.3.2260 changes — in plain words

**Change class:** no-behaviour-change — release note only: one upgrades/next fragment so a new release is cut from a verifiable build; no source, test or config change

## What this is

Instar puts out a new version (a "release") only when a merged change brings a release note with it. Version 1.3.2260 was put out a little after 07:20 on 19 December. It carried two things: a shorter test run for pull requests that change only tests and documents, and the server reporting which port it actually opened.

## What went wrong

Before a machine installs a release, the installer checks that what was built is exactly what the source says. For 1.3.2260 it could not prove that: while the desktop build ran, it checked out a different commit, because main moved during the build. So the installer refused it, which is the safe choice, and no machine installed it.

## What this change does

It adds one short release note and nothing else. That note is what makes the next release happen. The next release will contain the same two improvements, built in a way the installer can check. The note says honestly that this release republishes 1.3.2260's changes and why.

## What does not change

No code, no tests, no settings. The installer's check that refused 1.3.2260 stays exactly as it is, and it will check this release the same way.

## What a reader needs to decide

Nothing beyond the normal one review. If the next build also cannot be verified, the installer refuses it too, and we look at the build itself.
