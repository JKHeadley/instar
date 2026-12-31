# Side-Effects Review — A Follower Takes the Signed Release

**Version / slug:** `group-follower-takes-signed-release`
**Change class:** correction — corrects: observed: on 29 December 2026 a following computer got a version from the registry about eleven minutes after its signed package was there — surface: your other computers run a new version some minutes sooner

## What this change holds

Harm. When the leading computer runs a new version, the computer that follows it waits for the public package registry to list that version, 11 to 18 minutes, although the signed package of the same version is already there. For that time the two run different versions.
Smallest change. The leading computer adds one value to the notice it already sends: the commit its version was built from. The follower passes it to the installer, which already knows how to fetch and check the signed package.
Left out. No new setting, no new route, no new check and no new way to install; the wait between two computers that may lead stays.

## Decision points

None is added. The follower decides as before whether and when to install; the installer decides as before whether a package is valid.

## Over-block and under-block

Over-block: when a signed package exists for the commit but is not valid, nothing is installed, where the registry was asked before. That is wanted: a release whose signature does not fit is a reason to stop, and the leading computer names a newer version soon. Under-block: a leading computer whose own package names no commit sends none, and its followers wait for the registry as today.

## Failure modes

The leading computer already has a newer version on disk and has not restarted: the file no longer describes the running version, so no commit is sent. The file cannot be read: no commit is sent, the notice goes out all the same. The value is malformed on arrival: it is dropped, the notice counts. The release cannot be reached: the installer turns to the registry, as it does today. A wrong but well-formed value: it can delay an update, because no package is found for it (then the registry) or one that does not fit (then nothing is installed until the next attempt); it can never bring in another package. An older follower: it drops the unknown value and its signature check reads the same bytes.

## Level of abstraction

The value travels in the notice that starts the installation, and the check stays where the package is read. No second check stands in the follower.

## Interactions

The wait after the leading computer's start, the closing of the test line, the one reservation per attempt and the limits on repeated attempts are unchanged. An attempt that ends with an invalid package counts as a failed attempt, like every other failed installation.

## Signal vs authority

The value is a lookup hint without authority. The version the follower installs stays in the signed part. What may be installed is decided by the package's version, source and signer.

## Self-action

`none added`: no new loop, timer or retry.

## Class-Closure Declaration

`hint-lost-between-two-parts`: guard, one case holds that the follower hands on exactly what the leading computer sent, and one that a follower which does not know the value still accepts the signature (tests/unit/line-steward-peer.test.ts, tests/unit/line-steward-verifier-advert.test.ts).

## Multi-machine posture

This is about several machines: one sends, the others read. A mixed pair works in both directions, because each side treats the value as optional.

## Team posture

No person, permission or conversation is involved.

## Cases that hold the limits

No package there: the registry is used (tests/unit/AutoUpdater-development-artifact.test.ts). A proof that does not fit: nothing is installed (the same file and tests/unit/released-package.test.ts). A follower that does not know the value: the signature still counts (tests/unit/line-steward-verifier-advert.test.ts).

## Rollback cost

Take the commit back. Nothing is stored.

## Simplest robust route

`simplestRobustRoute`: yes. Start: the follower knows the version and not its source. End state: it asks for the signed package first and the registry second. Two simpler ways were looked at. Asking the release for the version alone does not work, because the proof is bound to a commit. Signing the value would stop every follower that is one release behind. Limits: one value per notice, one fetch per installation with the installer's own time limit, and the existing limits on repeated attempts.

## Seen before

- **Searched:** the notice of the leading computer, the installer of an exact version, and the way to the signed release.
- **Found:** the installer already takes a source commit and already fetches and checks the signed package; the route that installs one named version already passes it on.
- **Differs:** only the follower that acts by itself had no commit to pass.

## Constitutional review

One run on 30 December 2026 over the whole text and the change: three findings, each answered; the third added the section on the simplest robust route.
- **Judgment Within Floors** (the size limit of the notice now also covers the new value): the largest notice whose every field is legal has 1117 bytes, with the new value 1172, and the limit is 1536. So no valid notice can be refused because of it; the case with the largest notice carries the value.
- **Verify the State, Not Its Symbol** (the same version on disk does not prove that the running code came from that commit): right, and nothing rests on it. The value only says where to look; the package itself is checked for version, source and signer before anything is installed.
- **Simplest Robust Route** (the judgement was not written down): it is now, in the section of that name.
