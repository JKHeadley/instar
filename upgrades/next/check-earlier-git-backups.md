# Check earlier Git backups for private files

## What Changed

After updating, Instar checks earlier Git backup history using file names only. If it confirms that settings, machine keys or the secret store reached a backup destination, it adds a private notice for the owner. The check leaves backups and keys unchanged.

## What to Tell Your User

Nothing to do, unless a notice appears. It says what was found and asks whether the agent should help.

## Summary of New Capabilities

None. This is a correction.

## Evidence

We tested 35 cases using simulated backups. Twelve failed in a comparison build that included the new history check but lacked the repository visibility check and the changes to how the server delivers notices. Seven failures involved visibility and five involved startup or notice delivery.
