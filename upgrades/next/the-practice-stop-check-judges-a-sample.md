# The stop check in practice mode judges a sample instead of every turn

## What Changed

In practice mode the stop check asks the model for about one turn in fifty. Each row says with which chance it was chosen. The log answer counts the turns that were not drawn.

## What to Tell Your User

Your agent spends less of its model allowance on a background check that only takes notes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read on 25 December 2026 for the seven days before: every turn end in practice mode was judged by a model, and no notice was sent. The saving in daily use is measured after installation, not claimed here. Eleven planned cases fail without the change and pass with it: not drawn means no model call and no row, a drawn row carries its chance, an unattended run without a goal is drawn like any other, a named run is judged even when the draw says no. One control case ends the run while the model is still answering; then no notice is sent. Others show that enforce and agents without the practice judgment behave as before.
