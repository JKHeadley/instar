# Twelve views of the other machines answer again

## What Changed

An agent on several machines asked the others for twelve views with its own access token, and machines no longer share tokens, so they refused. Among them: why a session was ended, which account a machine uses, and whether it needs restart care. All of them now go over the signed connection between the machines.

## What to Tell Your User

If your agent runs on several machines, it can again tell you on any of them what happened on the others, for example why a session was ended.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 nine of these views named a machine that refused or was skipped. Tests with two servers that hold different tokens show each view with the other machine's row and no token sent. Both machines need this version.
