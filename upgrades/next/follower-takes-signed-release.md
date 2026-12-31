<!-- bump: patch -->
## What Changed

A computer that follows the leading one installs the version the leading one runs. The installer can take the signed package of that version from the release before the public registry lists it, when it knows the commit the version was built from; the follower did not know it and waited for the registry. The leading computer now sends that commit (`sourceSha`) in the notice it already sends, read from its own package file and only while that file still describes the running version. The follower hands it to the installer. The value stands beside the signature, not under it: a follower one release behind rebuilds the signed bytes from the fields it knows, so a new signed field would read there as a bad signature. A missing or malformed value changes nothing: the version comes from the registry as before.

## What to Tell Your User

Your other computers run a new version some minutes sooner.

## Summary of New Capabilities

A following computer takes the signed release of a new version without waiting for the registry.

## Evidence

- All 303 test files that belong to the local test line or to the installer of a signed package are green on this code joined with main: 9,218 cases. Five more need a signed-in Mac desktop and were left out, as always in this run.
- The two edited test files, tests/unit/line-steward-verifier-advert.test.ts and tests/unit/line-steward-peer.test.ts, are also green on GitHub's Linux: 58 cases.
- On the old code exactly the three cases that expect the source number fail; the others describe what stays.
- One case plays a follower that does not know the new value: it reads the same signed bytes and accepts the signature.
- The types of the whole program are green for both texts.
