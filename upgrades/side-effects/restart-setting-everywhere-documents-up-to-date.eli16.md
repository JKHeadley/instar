# Restarts are judged wherever they are set, and design documents are up to date

**Change class:** correction — corrects: observed: on 28 December 2026 the setting for restarts by itself did nothing on a machine whose agent is not a development agent, and five design documents still described behaviour that had been repaired — surface: machine care, the restart that a machine starts by itself, and design documents

These four small changes share no file and are tested together.

You can set for each computer whether it practises its own restarts or carries them out. On a computer with an ordinary agent this setting did nothing, and nothing said so. Now the setting counts on every computer. No computer restarts because of this: that still needs your yes for that computer.

When a long piece of work ends with something open, the last message says so in one sentence, and you can ask which pieces. The design document still described the older list of files. Now it says what really happens, and when the sentence does not come.

A plain stop always ends the work at once. A longer message that only sounds like a stop interrupts the running step, and the agent reads your whole message. The design document still described the older behaviour, and now it says what really happens.

When you pair two of your own agents, one tap finishes it, and this tap still counts after a restart. The design document said that a restart forgets it. Two more documents were behind as well. Now all three say what the program does.

To undo all four, revert the change.

## Restarts are judged wherever the owner has set it

A family has a rule for the old heater in the cellar. When it has run too long, somebody may turn it off and on again. First they only want to practise: a notebook hangs beside the heater, and somebody writes down “today I would have done it”.

In the first house this works. In the second house somebody hung up the sign “Please practise” as well. But nobody had been told to go down there. The sign hung on the wall, the notebook stayed empty, and nobody noticed.

Now the rule is simpler. Wherever the sign hangs, somebody goes down and practises. Where no sign hangs, nobody goes, just as before.

Nobody turns off a heater because of that. For this the family still has to say yes, for each house on its own. And before anybody touches the switch, they look again whether somebody is just taking a hot bath.

Only the notebook of the second house is still thin. It begins on the day on which somebody goes down for the first time.

To undo the change, revert it.

## The document says what a person hears when a run ends with open work

When you give an agent a long piece of work, it runs on its own until the goal is reached or the time is over. Sometimes it has begun something on the way that is not finished yet. There is a design document that says what the agent must do then.

The document said: the agent sends a list of the files that are left over, and a second notice beside it. In practice this list helped nobody. File names say nothing to a person, and the second notice repeated the first. Both were removed some time ago, but the document still asked for them.

Now the document says what really happens. The last message of the run has one sentence: how many pieces are open, that you can ask which ones, and that you can write "finish them". The list itself stays in the record, so that the agent can explain each piece in plain words.

The document also says openly when you do not hear this sentence. It comes in Telegram only. It is missing when the server did not answer in time, and when the coding tool's own goal loop ended the run. After an emergency stop you only hear that the run was stopped, because you ended it on purpose.

One more part was missing: how you change the goal of a run that is already going. The server accepts a new goal only with a new message of yours that it received itself.

Nothing changes for you in use. No code is part of this change. If a sentence turns out wrong, taking the change back restores the old text.

## The document says that a guessed stop no longer ends the work

You can stop an agent at any time by writing "stop". This must always work, at once. But people also write longer sentences with such a word in them, for example "please stop painting, write a list first". That is a new task and not an emergency.

A small check looks at such messages. The design document of this check still said that its guess ends the whole session. That is what it did in the past, and it ended work that nobody wanted to end. It was repaired, and the document was left behind.

Now the document says what really happens. A plain "stop" ends the session as before. A longer message that sounds like a stop only interrupts the step that is running. The agent then reads your whole message. It knows the conversation, so it can tell whether you meant a stop or a new task.

The document also names one gap. If the conversation runs on another computer, your message arrives there with a warning in front, but the running step is not broken off.

One part is new and off at first: the check may read up to three messages before yours, so that it understands "cut that out" better. It is off until you turn it on, because those messages then go to the same models as your message.

Nothing changes for you in use. No code is part of this change. If a sentence turns out wrong, taking the change back restores the old text.

## The documents say what a restart keeps when two agents pair

Every larger part of the agent has a design document. It says how the part should behave and why. Later builders and reviewers read it before they change anything.

In the last days several repairs landed, and their documents were left as they were on purpose. An approved document should not change quietly inside a change of the code. So it gets its own small change, and this is it.

The first document is about pairing two agents. When you send an invitation to another agent of your own, you can tap "It's one of my agents", and the pairing finishes by itself. The document said that a restart forgets this tap. That was true once. Today the agent looks at the tap again when it starts. If you are still its owner and the invitation is still open, the tap counts. If not, it allows nothing, and you are asked as usual. The document now also says when a question comes a second time, and how two invitations are told apart.

The second document is about the list of messages an agent has received. A message for a busy session waits in its input line. The list first says "not handed on". When it is proven that the text was typed, this one entry is corrected.

The third document is about the tool that checks design texts. It gives slightly different answers each time. The newest run counts, so nobody can show an older and nicer one.

Nothing changes for you in use. No code is part of this change. If one of the sentences turns out wrong, taking the change back restores the old text.
