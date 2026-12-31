<!-- bump: patch -->
## What Changed

A computer that follows the leading one installs the version the leading one runs. The installer can take the signed package of that version from the release before the public registry lists it, when it knows the commit the version was built from; the follower did not know it and waited for the registry. The leading computer now sends that commit (`sourceSha`) in the notice it already sends, read from its own package file and only while that file still describes the running version. The follower hands it to the installer. The value stands beside the signature, not under it: a follower one release behind rebuilds the signed bytes from the fields it knows, so a new signed field would read there as a bad signature. A missing or malformed value changes nothing: the version comes from the registry as before.

## What to Tell Your User

Your other computers run a new version some minutes sooner.

## Summary of New Capabilities

A following computer takes the signed release of a new version without waiting for the registry.

## Evidence

- The new and changed cases stand in the two test files of the notice and of the follower. They are green on the final text.
- On the old code the cases that expect the source number fail, and the cases that describe today's behaviour stay green.
- One case plays a follower that does not know the new value: it reads the same signed bytes and accepts the signature.
- The types of the whole program are green for both texts.
