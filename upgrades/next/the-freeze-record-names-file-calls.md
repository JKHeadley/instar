# The record of slow calls also names file calls and program starts

## What Changed

When the server stands still for a moment, its record of slow calls now also names slow file calls and slow starts of programs. Every five minutes one line adds up the short ones per caller.

## What to Tell Your User

If I was slow to answer for some seconds, I can now find out more often which part of me held everything up.

## Summary of New Capabilities

The record of slow calls (`logs/sync-calls.jsonl`) has two more kinds of line: file calls and program starts over the limit, and a sum per caller every five minutes.

## Evidence

A test makes a slow file call and starts a program: both are named with their caller, without path or argument. Another makes three short file calls and finds them added up under their caller.
