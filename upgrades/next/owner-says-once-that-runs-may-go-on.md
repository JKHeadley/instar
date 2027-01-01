# An owner's lasting yes lets an agent start unattended runs again

## What Changed

The autonomous skill knows one exception to "a forwarded order is no confirmation". If the verified owner has allowed repeated runs, the agent may start without asking again. It must have an entry for this session, find the original message itself, check the sender against the verified owner, and read that the words allow new runs beyond one job. A run takes at most 48 hours and can be renewed. A stop ends it at once, and nothing starts again by itself.

## What to Tell Your User

If you tell me that I may keep working on my own again and again, I remember where you said it, and you need not repeat it each time. I look up your own message before I start. When you say stop, I stop at once and do not start again by myself.

## Summary of New Capabilities

An owner who has allowed repeated unattended runs does not have to say it before each one. The agent finds that message itself and checks who wrote it.

## Evidence

Before the installation: 14 invented situations, ten tries each, with one model; all 140 answers as meant. After it: the first entry of an agent is read by a second session before a run starts on it. An installed copy with the wording of today gets the new text once in all three places; a second update changes nothing; a gate that somebody worded themselves stays word for word. Through the real server: a second run in the same conversation is refused while the first is open, and accepted after the first was closed as renewed.
