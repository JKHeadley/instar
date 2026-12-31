# Restore clean npm installs for the website

## What Changed

Update only site/package-lock.json to match the existing package manifest.

## What to Tell Your User

A clean copy of the website can install its packages with npm ci again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

With installation scripts disabled, npm ci failed with EUSAGE on the earlier lockfile and succeeded on the corrected file. npm ls --all then passed. With installation scripts disabled, npm ci failed with EUSAGE on the earlier lockfile and succeeded on the corrected file. npm ls --all then passed.
