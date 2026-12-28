# A chat and the topic list open while another machine is silent

## What Changed

The topic list and a Telegram chat no longer wait two seconds for a machine that does not answer. What that machine said last stands there until it answers again.

## What to Tell Your User

While one of your machines sleeps or is out of reach, only the first opening still waits up to two seconds; after that chats open without the pause. A message that lies only on that machine comes as soon as it answers.

## Summary of New Capabilities

None. This is a correction.

## Evidence

At most one running request for each machine and question. The memory holds at most 16 topic lists and 32 chat pages, each kind up to 4 MB; the page used longest ago goes first. A request in the background ends after ten seconds, also when the signed way never finishes. Fifteen new cases, nine of them fail without the change. Over HTTP with a second machine: the names and messages known last are there at once; a renamed topic and a message that lives only on the late machine come with the next read; a refusal, or a machine that left the group, takes its rows away; scrolling back asks the machine itself; a machine that serves Telegram keeps the last word on a name, but not once another one serves. Two phones with different rights: a member sees nothing of what the owner has just read. One case runs with the real Telegram part and the real routes from start to end.
