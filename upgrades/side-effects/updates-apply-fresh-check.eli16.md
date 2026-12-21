# Update Now Checks First — Plain-English Overview

> The one-line version: when someone asks the agent to update right after a new release, it now looks for that release itself and installs it, instead of quietly doing nothing.

## The problem in one breath

Each agent has an updater that checks for new releases on a timer. Asking it to "update now" only installed a release the timer had already noticed. Right after a release, before the timer's next check, the request found nothing waiting, did nothing, and still answered as if it had worked. On 15 December this happened to one agent for about 20 minutes after release 1.3.2216, even though the agent's own status page already showed 1.3.2216 as available.

## What already exists

- **The timed updater** — checks the package registry on a schedule, remembers a newer release as "pending", and can install it automatically or on request.
- **The "update now" request** — tells the updater to install whatever is pending.
- **A loop-breaker** — the updater never installs the same release twice, so a machine that installed a release but has not restarted yet is not stuck reinstalling it.

## What this adds

When "update now" finds nothing pending, the updater checks the registry once itself. If a newer release exists that it has not already installed, it installs it through the normal path. If not, it installs nothing and says plainly why: already up to date, already installed and waiting for a restart, or the check could not reach the registry. That reason appears in the updater's status, which is what the "update now" request already returns.

## The safeguards

**No reinstall loops.** The same loop-breaker rule as the timed check applies: a release already installed is never downloaded again.

**No change to the safety holds.** The checks that run before an install (another install in progress, the restart-deferral override, the machine pairing policy) all still run, in the same order.

**Never two installs at once.** Checking the registry takes a moment, and the timed updater could start an install during it. After the check the request looks again, and if an install has started it leaves that one alone.

**A broken install gets repaired.** Sometimes the updater's record says a release is installed while the files on disk are still the older version. The updater already warns about this and says "update now" is the fix; the request now does repair it, instead of answering "waiting for a restart".

**Nothing new is stored.** The new "what happened" answer is kept in memory only, so undoing the change is a plain revert.

## What ships when

One small change to the updater and one new test file, after it passes its test run.

## What you actually need to decide

Nothing: this is a correction to existing behaviour, approved by the agent under the standing rules; the operator hears that it shipped.
