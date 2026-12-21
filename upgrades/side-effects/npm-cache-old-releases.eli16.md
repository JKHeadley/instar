# Old Update Downloads Are Cleared — Plain-English Overview

> The one-line version: after the agent updates itself, it now throws away the old copies of its own downloads that nothing can use any more.

## The problem in one breath

The agent is delivered as a package of about 47 MB, and the tool that downloads it (npm) keeps a copy of everything it ever downloads. When releases come many times a day, those copies pile up. On 21 December one test machine held 26 old copies, more than 1 GB, and its disk was close to the point where new test runs are no longer started.

## What already exists

- **The updater** downloads a new release, checks that it works, switches to it, and keeps the version before it as a way back.
- **The disk cleanup** can empty npm's whole store, but only when that store is large and nothing on the machine is installing. On a busy machine that moment may not come for hours.

## What this adds

When an update has finished, the updater looks in npm's store for the agent's own releases that are older than both the version now running and the one kept as a way back. It asks npm to remove those, one by one.

## The safeguards

**Only our own old downloads.** Other packages in the store are never touched, and the store as a whole is never emptied by this step.

**The way back is kept.** The running version and the one before it stay in the store. If the store or a version number cannot be read, nothing is removed.

**No disturbance to others.** The store can be shared by several agents on one machine. Before each removal the step looks for a running install, however long it has been running, and for fresh writes in the store. If it finds one, or cannot tell, it stops and the next update tries again.

**An update never fails because of it.** The step runs last, takes about a minute at most, and any problem only ends the step.

## What ships when

One small new file, a few lines in the updater, a better way to recognise a running install that the disk cleanup shares, and tests, after its test run passes. It takes effect from the first update installed by a version that contains it.

## What you actually need to decide

Nothing: this corrects existing behaviour, and undoing it is a plain revert. A removed copy is downloaded again if it is ever needed.
