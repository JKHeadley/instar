# Progress notes can arrive in Telegram without a sound

## What Changed

The reply script accepts --quiet. The update recognizes the previous shipped script and the agent guide explains when to use the flag.

## What to Tell Your User

You can read quiet updates in the chat whenever you are ready. You do not need to change any settings.

## Summary of New Capabilities

The agent can send a progress note to Telegram without a sound: telegram-reply.sh --quiet before the topic number. The server keeps the sound for an answer, a question, an alarm or when it cannot read the history, and says why.

## Evidence

The planned comparisons on the old code expect the script to fail before it can deliver a quiet note into history, reach an older endpoint, explain a question or save the quiet request after a refusal. The route lacks the silent setting for a plain retry, a split note and a forwarded note. It gives no reason for keeping sound on for questions, health alarms, a person waiting across a restart, unreadable history or a full reply after an acknowledgment. The relay drops the reason when only the receiving computer knows someone is waiting. The cases use an invented chat and inspect outgoing Telegram requests, topic history, the team phone callback and the waiting record. One comparison checks the exact ordinary request and another sends the word true as text. The older endpoint is simulated by discarding metadata. These checks cannot establish what a phone played.
