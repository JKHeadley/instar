# A notice to a deleted Telegram topic reaches a living one

## What Changed

A message to a deleted Lifeline topic arrives in the topic for alerts. The agent remembers the old number, also over a restart, so an answer to the old conversation arrives too.

## What to Tell Your User

If the Lifeline topic in Telegram was deleted, messages from your agent to it were lost without a word. They now go to the topic where you already get alerts. Only if there is none, one new topic is made. You need to do nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing more is sent while the topic lives. After a refusal the message is tried at the next known topic, and only as long as that one is gone too. It arrives once, and no check runs in the background. Twelve cases fail without the change. Three run through the real send store: the refused message arrives once in the alerts topic, a refusal for another reason goes nowhere else, and when the answer of the alerts topic is lost the text is not sent there again. Three messages at the same moment make one topic, also after a restart. If the new topic takes no message either, no further one is made. When a serving machine and a standby send at the same moment, one topic is made. A topic of the issues group, which other people read, is never used. An unclear answer never leads to a second send. A card with an Approve button names the topic it really stands in, so the tap there counts. If no place is found, the caller hears it and the health view shows it once. A topic with a name of its own keeps its name.
