# The scope reminder no longer blames one session for reminders shown to others

## What Changed

The reminder still tells the agent how many actions it has taken without reading design documents. It no longer says that the agent dismissed a particular number of checks.

## What to Tell Your User

An agent reviewing the scope of a task still gets the same questions, without a misleading claim about its earlier choices.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A short session received a warning about hundreds of dismissals on 21 December 2026. A separate example uses a session with 20 actions and a shared count of 454 to show how those numbers can differ. Two added cases use temporary folders. One starts with 20 actions in the current session and a shared count of 454. It checks that work pauses, the reminder mentions 20 actions and keeps the general warning, and the saved count rises to 455. It also checks that the reminder contains neither the accusation nor 454. This is the one expected failure without the correction. The second case checks that a shared count of two still pauses work without adding the general warning. It should pass either way.
