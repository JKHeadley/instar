# Ordinary talk in a Slack channel no longer brings a refusal

## What Changed

In a Slack channel, a person who is not on the agent's allowed list no longer gets a private refusal for ordinary messages to other people. The refusal still comes when that person writes to the agent directly, mentions it, or uses its conversations command.

## What to Tell Your User

Nothing. Who may talk to your agent stays exactly as you set it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report of 18 and 19 June 2026 of a notice after every ordinary channel message. The path was followed in the code on 25 December: the notice was sent before anybody asked whether the agent had been addressed. New cases on a local adapter without a real Slack connection: ordinary talk of a person who is not allowed brings no notice and is not handed on; a mention, a direct message and the known command each bring one notice and are not handed on; an allowed person is handed on as before. The first fails without the change. No message was sent to a real workspace, because the decision is made before anything is sent.
