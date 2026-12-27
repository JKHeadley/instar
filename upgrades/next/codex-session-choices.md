<!-- bump: patch -->

# New sessions show the Codex models on the chosen machine

## What Changed

The Dashboard checks the local Codex list on the machine that will run a new session. The menu leaves out hidden and retired models. When Codex has no readable list, the engine label says “Codex CLI (built-in list)”.

## What to Tell Your User

Choose a machine and a model as usual. If Codex stops offering your choice while the form is open, the list refreshes so you can pick another model. No session starts with that rejected choice. If a saved model is gone, a new conversation stays on Codex and uses its account default. Your saved setting stays unchanged. Telegram explains the change in one line. In the app, only the audit log records which model was left out.

## Summary of New Capabilities

This corrects the choices in an existing form.

## Evidence

The menu on one machine went from sixteen named choices to nine. The lightest listed model answered a separate test. Browser checks at 390 and 1280 pixels also showed the old machine’s choices disappear after a failed switch.
