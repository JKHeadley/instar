# The owner can send the words of one report from Slack

## What Changed

When an owner asks for it in Slack, the agent shows the whole text of one report in the private chat and sends it only after the owner’s press there.

## What to Tell Your User

Tell me in Slack “send this report” and I show you in our private chat exactly what would leave, who gets it and what an AI does with it. It goes out only if you press “Send it”.

## Summary of New Capabilities

Send the words of one report from Slack after the owner’s press.

## Evidence

On a test agent with an invented report: one press in the private chat, and the words arrive in the closed folder of the receiver. Then the first real wish of an owner in Slack is read once by its state only. On the production server with the real Slack adapter and a recorded Slack: the question goes to the owner’s private chat, one press of the owner sends exactly the words shown, the answer takes the place of the question, and the end is told in the same chat. Refused: another person, another chat, another message, another workspace, a second press, an owner or a workspace that changed after the question, an old message, a message used twice, an owner who is not named or may not write there, and an agent that more people can write to. All reports are invented.
