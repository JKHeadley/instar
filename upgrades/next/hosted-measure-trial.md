<!-- internal-only -->
# Hosted measurements, trial

## What Changed

A trial workflow that lives only on its own branch and is never merged. It runs the same tests in two arrangements on one hosted machine and compares the computing time. It is no required check, and nothing that Instar ships is changed.

## Evidence

The workflow starts only for branches named `echo/hosted-measure-*`, reads the repository and writes nothing to it.
