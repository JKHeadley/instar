# A machine announces its lasting name and no longer a throwaway tunnel name

## What Changed

A machine can have a lasting public name that is served from outside the agent, for example by a tunnel service of the computer itself. The agent then also opened a throwaway tunnel and announced that name to its other machines, where it soon was dead. It now announces the lasting name.

## What to Tell Your User

If one of your machines has a lasting public name of its own, your other machines keep reaching it there after a restart. Nothing to set up.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 a machine announced a throwaway name that no longer existed while its lasting name answered; another machine failed to sync with it about 100 times an hour. Tests cover the repaired case and the ones that stay: no lasting name, and a throwaway tunnel as the backup of the agent's own named one.
