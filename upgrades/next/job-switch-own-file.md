<!-- bump: patch -->
## What Changed

The On and Off switch for a scheduled job (`PATCH /jobs/:slug`) now writes to the job's own manifest when it has one, instead of only to `jobs.json`. `POST /jobs/:slug/enable` answers 404 for a job without a manifest instead of "ok".

## What to Tell Your User

The On and Off switch on the Schedule page now also works for my built-in jobs. Before, it showed an error and the job stayed as it was.

## Summary of New Capabilities

None. This repairs an existing switch.
