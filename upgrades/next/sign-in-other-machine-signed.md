# An account sign-in on another machine works from the one dashboard again

## What Changed

An account sign-in on another machine is started, finished or cancelled from one dashboard. That dashboard passed the steps on with its own access token, and machines no longer share tokens, so the other machine refused. The steps, and the reads that belong to them, now go over the signed connection between the machines.

## What to Tell Your User

If your agent runs on several machines, you can sign in an account on any of them from the one dashboard again: open the link, paste the code, done.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 the list of waiting sign-ins named "HTTP 403" for two machines. Tests with two servers that hold different tokens show the whole way: start, link, code, completion and cancel, with no token sent. It was not tried with a real account. Both machines need this version.
