<!-- bump: patch -->
## What Changed
The request-tracking ledger (what my person asked for, and whether it is really done) folds its records on the server's main thread. It was doing far more work than it needed, several times per message and about eight times per review pass:
- each fold re-read and parsed this machine's whole own journal stream (about 10 MB on the busiest machine), only to throw those records away;
- each write it made emptied the journal reader's cache;
- it built its own cache key by serialising every record.

Now:
- the ledger reads only the other machines' journal streams, which are small and cached until they change;
- a fold that does not need fresh peer data reuses the last peer read;
- the cache key is a counter plus a digest of the peer set.

An unchanged ledger is no longer folded again. A new own write or peer change is still seen by the very next fold.

## What to Tell Your User
Tracking what you have asked for was briefly freezing the agent's server for up to about half a second at a time on a busy day. That work now takes a fraction of a millisecond when nothing has changed. Nothing changes in what is tracked or how, and you do not need to do anything.

## Summary of New Capabilities
No new capability. The journal reader gains a peer-only read (`loadPeerOriginRecords`) for stores that keep their own records locally.

## Evidence
On the Studio's live ledger (6,357 records, 8 Dec 2026), read-only:
- eight peer-refreshing folds took 94.7 ms before the change and 0.1 ms after; this excludes the journal re-read;
- the removed own-journal read alone was about 50 to 65 ms per fold, for parsing 7,481 entries before validation and copying;
- the peer stream is 358 entries and reads in about 1 ms.

The worst single block measured on 7 Dec was 588 ms. Unit tests cover the peer-read counts, cache reuse, the visibility of own and peer changes, and a randomised check that the cached fold equals a fresh fold.
