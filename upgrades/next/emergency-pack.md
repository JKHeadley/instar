# Packing a development build is no longer refused while npm's label for the newest version stays behind

## What Changed

When npm takes no releases from us, `scripts/development-release.mjs pack` builds one without it. It first makes sure that main carries the version npm published last. For that it asked for npm's label "latest", which can stay behind the versions npm really holds. It now takes the newest ordinary version from npm's list.

## What to Tell Your User

Nothing to do. This concerns only how a development build is packed when npm takes no releases.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Observed: the label stood more than twenty versions behind the newest one, and main's own version was refused before the build. A test with a stand-in for npm holds both sides: the newest version in the list goes on to the build, the version the label names is refused. The build itself is not part of this test.
