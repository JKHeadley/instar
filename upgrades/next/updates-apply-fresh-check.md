<!-- bump: patch -->

## What Changed

Asking the agent to update right after a release now installs it. Before, "update now" (POST /updates/apply) acted only on a release the timed check had already noticed. Between a publish and the next timed check it found nothing waiting, installed nothing and still answered 200, while the updates page already showed the new version (seen for about 20 minutes after 1.3.2216). Now, when nothing is waiting, the request checks the registry once itself. A newer release it has not already installed is installed through the normal path, with every existing hold and policy check. A release recorded as installed that is not actually on disk (the stranded case the updater already warns about) is installed again, as that warning promises. Otherwise nothing is installed, and the status it returns says why in a new field, lastApplyOutcome: up-to-date, already-installed-awaiting-restart, or check-failed.

## What to Tell Your User

Nothing to do. When you ask me to update right after a new release, I now install it straight away, or tell you plainly why there was nothing to install.

## Summary of New Capabilities

None; a fix to the update-now request, plus a plain reason when it installs nothing.

## Evidence

tests/unit/AutoUpdater-apply-fresh-check.test.ts: with nothing pending and a newer release on the registry, the apply checks once and installs it (outcome started, with the version); with the running build current, nothing is installed and the outcome is up-to-date; with the latest already installed and awaiting restart, it is not downloaded again (already-installed-awaiting-restart); a failed registry check installs nothing and reports check-failed without throwing; an update the timed check already found is applied without a second check; a STRAND (recorded as applied, but the shadow install holds an older version) is re-applied; an install that starts while the check is in flight is not run a second time.
