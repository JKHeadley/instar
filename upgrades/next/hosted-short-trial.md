<!-- internal-only -->
# Hosted short runs, trial

## What Changed

A trial workflow that lives only on its own branch and is never merged. It runs short test lists of single changes on hosted machines, so that the answer can be compared with the test Mac. It is no required check, and nothing that Instar ships is changed.

## Evidence

The workflow starts only for branches named `echo/hosted-short-*`, reads the repository and writes nothing to it.
