<!-- internal-only -->
# Hosted compare trial

## What Changed

A trial workflow that lives only on its own branch and is never merged. It runs four landed changes that the test Mac has already judged once more on hosted machines, so that both answers can be compared. It is no required check, and nothing that Instar ships is changed.

## Evidence

The workflow starts only for branches named `echo/hosted-parts-*`, reads the repository and writes nothing to it.
