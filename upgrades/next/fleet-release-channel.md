# Publish numbered releases without moving the public update channel

## What Changed

Publish the packed release with the fleet tag and allocate version numbers from stable registry versions and consumed release tags.

## What to Tell Your User

If you use automatic updates, you can leave your settings alone. You stay on your current version until the next daily release. We offer at most one tested version a day. If no newer version has passed the checks, you may wait longer than a day. You can keep using the version you already have.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the next release, verify the exact archive, both tags and the next version calculation. Tests use local substitutes for publication. The release checks use local stand-ins for the registry to examine the archive, the release tag and the next version number. The first real publication still needs verification.
