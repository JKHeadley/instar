# Ask about changing project priority only when the reason still holds

## What Changed

Use confirmed goal completion or competing waits for the same subscription. Recheck the source and current priority before opening a card, including a saved retry.

## What to Tell Your User

Your agent can suggest a change to project priority again. You decide whether to accept it. A delay by itself no longer brings you a question.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The baseline produced six planned assertion failures. Three additional planned cases called priorityReasons, which the baseline lacks. Those three errors establish missing coverage only. The repaired tests cover the morning boundary, saved retries, completed goals, shared waits and refusals after wait replacement.
