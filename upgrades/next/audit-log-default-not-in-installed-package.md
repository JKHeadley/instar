## What Changed

When instar runs from inside its own installed package and no audit folder is set, its git and file audit lines no longer go into the installed package. They go to the agent's state audit folder, or to a per-user audit folder when the state folder is not known, and instar says so once on stderr. An empty audit-folder setting now counts as not set for both audit logs. A stray audit folder inside the package had made the next update refuse to install.

## What to Tell Your User

Updates no longer get stuck because instar wrote its own safety log inside the installed program. Nothing for you to do.

## Summary of New Capabilities

No new setting. An audit folder set on purpose still wins, and turning the audit log off still turns it off. A line that cannot be written is still lost as before: with a warning for git and file operations, silently for credential lookups.

## Evidence

On the same code, focused checks passed 1,505 of 1,505 (unit 1,224, integration 165, end-to-end 116), and all five mock Pi cases passed. Full verification still owes 2,369 unit, 964 integration and 703 end-to-end files.
