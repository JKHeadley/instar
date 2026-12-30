# Unchanged key files and job files are not opened again

## What Changed

The agent reuses unchanged quote keys and job files. When it records a withdrawal, it checks that record before using the quote again.

## What to Tell Your User

Your agent no longer opens the same small files again and again, which could hold up its answers while the disk was busy. When it records a deletion, it checks that record before it uses a stored quote again. Your other computers carry out deletions when they receive them.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The record of slow calls of a running server over one evening and night: opening keys and opening job files were the largest groups of small reads. The new cases count the reads: a key used five times is opened once instead of five times, and a job file listed three times is opened once instead of three times.
