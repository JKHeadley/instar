# Machines of one agent can read each other's stand-downs and claim audit again

## What Changed

An agent on several machines asks the others which conversation copies are standing down, and for their audit of completion claims. It asked with its own access token, and machines no longer share tokens, so the others refused. Both reads now go over the signed connection between the machines, and so does the check that keeps two machines from silencing each other in one conversation.

## What to Tell Your User

Nothing to do. If your agent runs on several machines, it can again see on each of them why a conversation went quiet on another one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 the pool view of stand-downs named "HTTP 403" for two machines. Tests with two servers that hold different tokens show both views with the other machine's rows and no token sent. Both machines need this version.
