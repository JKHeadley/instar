# A commit signing problem is told truthfully, and once

## What Changed

If commits cannot be signed on a machine, the start now says so, with the reason, instead of claiming that signing is set up. The same problem is reported once and not at every start.

## What to Tell Your User

Nothing. Commits and the exchange between machines work as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

About 48 reports of this one failure since 20 November 2026. With a made-up key of the kind Instar writes, the installed ssh-keygen answered "invalid format". Seven new cases with a made-up key and stand-ins for the tools: the format is named only when ssh-keygen itself names it; another refusal, a missing tool and a refused write say only that the check failed; an unchanged problem over three starts makes one report, one message and stays visible; another tool version or another reason is told again; after signing worked, a later problem is told as new; a real init prints what the check found; the server start prints the same answer. Six of them fail without the change; the case of the other tool version passes before and after.
