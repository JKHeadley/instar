<!-- bump: patch -->

## What Changed

The Chief of Staff page loads its journal in a worker. Health checks refresh scheduled-job failure counts asynchronously and can serve readiness while the refresh runs. Authenticated diagnostics now show measured request completion times and identify Chief of Staff calls made by Needs You.

## What to Tell Your User

Opening the Chief of Staff page or Needs You moves the journal file reads away from the server thread that answers requests. Job failure details can take a moment to appear after startup.

## Summary of New Capabilities

The Chief of Staff read shares a verified journal snapshot across overlapping requests. An operator investigating slow requests can see their completion times and distinguish reads started by Needs You from calls with an unknown origin.
