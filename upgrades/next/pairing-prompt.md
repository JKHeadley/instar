# Telegram pairing and backup consent questions

<!-- bump: patch -->

## What Changed

Two Telegram questions, the pairing invitation with its Approve and Decline buttons and the private question about using a backup connection, are now sent as owner decisions. Before, the pairing question carried no label, so the quiet feed kept it and the owner never saw the buttons.

## What to Tell Your User

After the update, sending an agent invitation in Telegram brings the Approve and Decline buttons to that conversation. Requests to use a backup connection still go to the owner privately. You choose what happens in both cases.

## Summary of New Capabilities

Both prompts now use the existing delivery rule for owner decisions, even when the surrounding message would go to the quiet feed. This update changes no permissions or notification preferences.

## Evidence

A new unit test sends both questions inside a quiet notification and checks that each reaches Telegram with its buttons, while an ordinary notice in the same place stays in the quiet feed.
