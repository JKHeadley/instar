# A green result waits for a suspect main also across a release

## What Changed

While main is suspect, a green result is kept also when only certified release commits landed during its run; before, a full run was repeated.

## What to Tell Your User

Nothing you need to do. A change that has passed its test is no longer tested twice because of a release note.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A test case that fails without the change, and one that guards the refusal after a real change.
