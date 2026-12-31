# Repeated project checks reuse unchanged journal files

## What Changed

Repeated project checks can reuse files that have already been checked. An append no longer requires reading every unchanged archive again.

## What to Tell Your User

No action is needed. The first check after a restart still reads the history.

## Summary of New Capabilities

None. This reduces repeated file reads.

## Evidence

On each path four disposable archives held 32 MiB and the current file held 523 bytes. An unchanged repeat read zero file bytes. After an append each reader read only the 1,046 bytes of its current file. After an archive was damaged, both readers reported an incomplete history on two consecutive checks. The byte counts measure file reads on invented data, not response time on a running server.
