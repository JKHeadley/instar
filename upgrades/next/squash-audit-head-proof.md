# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

When a change lands on main as a squash, the local verifier can skip a full main run if the exact landed tree was already tested and passed. One condition is that the audit files (the audit reports, the standards registry, the audit scripts and the audit test) match a check that passed. Until now, the only accepted proof was "unchanged from the tested base". So any landing that added an audit report always paid a full main run, even though its own tested run read that exact report. The verifier now also accepts "equal to the tested PR head", which is the commit the audit test reads its reports from. The existing proof is unchanged and is tried first. Because the changed file is part of the verifier's own version, installing this re-checks pending local-verify records once.

## What to Tell Your User

Nothing to do. Changes that add an audit report no longer force an extra full test run after they land, so the line moves a little faster.

## Summary of New Capabilities

No new feature. A narrower refusal in the equal-tree credit for squash landings.
