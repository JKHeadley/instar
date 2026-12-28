# The judge of a possible stop can read the messages before it

## What Changed

The owner writes "cut that out". Before it stood "Rewriting the diary, page 9 of 200": the work is interrupted. Before it stood "Which scene should the film end with?": the message is delivered as an answer and the work goes on. With the setting off, the judge sees only the three words, as before.

## What to Tell Your User

I can now read the messages before yours when I decide whether you mean "stop". It is off until you ask me to turn it on, because those messages then go to the same model as the message itself.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A message in Telegram that may be a stop is judged by a model, which sees that one message and nothing around it. "Cut that out" can mean the work or a scene in a film; without the conversation nobody can tell. On 72 measured sentences of this kind the judge was wrong in 37. New cases: what is sent to both models, three messages at most, a long one cut, an instruction inside an earlier message that stays data, both bars just below and just at them, half an answer, a conversation that cannot be read or does not exist, the setting off, a slow first model, a failed backup that was not needed, a long message judged alone, and the same words in two conversations through both ways a Telegram message comes in. Joined with main of 2026-12-28, no case fails: 22 test files with 843 cases that pass on a Mac. Without the change exactly the sixteen new and changed cases fail, each on its own check. Types of the whole program are green, and all 58 lint rules pass. The models are stand-ins in these cases. How well the questions judge was measured apart from this change, on sealed invented sentences: 8 of 72 wrong instead of 37, and every one of seven real stops caught.
