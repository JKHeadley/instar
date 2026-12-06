# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Project Momentum's daily purpose review now uses fixed failure labels in its diagnostics. If an error cannot be inspected, the review uses a general label and continues with its usual fallback.

## What to Tell Your User

A failed purpose-review step still reports which operation failed. Its diagnostic omits the original error text, including any private details it contained.

## Evidence

The cleanup passed 588 Mini tests, Laptop TypeScript, 23 integration tests and seven startup tests, including the brief-intake failure. The matched source scan confirmed removal of all 31 targeted diagnostic findings.
