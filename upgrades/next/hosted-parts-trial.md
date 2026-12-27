<!-- internal-only -->
# Hosted parts trial

## What Changed

A trial workflow that lives only on its own branch and is never merged. It runs the test files of one landed commit in sixteen parts on sixteen hosted machines and reports the times. It is no required check, and nothing that Instar ships is changed.

## Evidence

The workflow starts only for branches named `echo/hosted-parts-*`, reads the repository and writes nothing to it.
