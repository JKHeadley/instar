# A stop reaches a conversation that runs on another machine

## What Changed

When your agent runs on several computers, a stop in Telegram now goes to the computer that runs the conversation. It ends the session there, and the answer is what that computer reports.

## What to Tell Your User

If your agent uses more than one computer, "stop" in Telegram now works for conversations on every computer that has this update. Before, the work could go on after your stop. If the other computer cannot be reached or does not have the update yet, you read that the stop could not be carried out or confirmed, and which computer it is. A stop is only carried out within two minutes of your message, so it never ends work you started later.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation, reading only: whether every stop for a conversation on another machine has a recorded result, and how many of them the other machine confirmed. Cases with two machines and signed commands between them: the session there ends once, also when the message comes twice or the first computer restarts; nothing is ended for another person, another sender, another conversation, a newer session or after two minutes; once the person has written something new, a stop that is still waiting ends nothing; without an answer the reply never says that it stopped. A trial with two real servers on one computer, with throwaway sessions and a stand-in for Telegram that caught the replies: before the change the work on the second one went on after the stop and the reply said that the result could not be verified; with it the work ended and the reply said so, also when the second server was away and came back within two minutes. Two separate computers and an older version on the second one were not part of the trial.
