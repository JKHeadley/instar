# Archived messages give their space back, and an unreadable message gets an answer

**Change class:** correction — corrects: observed: 17 of 77 reports of growing files since 2026-11-29 name the store of sent Telegram messages, and on 2026-12-24 138 of the 163 MB of its message table on one machine were empty; and, read in main on 2026-12-24, a voice message, audio file or video sent in Telegram ends without an answer, a notice or a log line, and the new test is red on that code — surface: archiving in the store of sent Telegram messages, and the answer to a Telegram message that cannot be read

These two changes share no file and are tested together. An agent keeps every Telegram message it sent in a file. Old texts are moved to an archive, but the space they took in the file was never used again, so the file grew with every message. Now the freed space is used for the next messages. Before anything is taken out, the archived copy is read back and compared. A file that is already large stays as large as it is.

The other change is for the person who writes to the agent. When somebody sent a voice message, an audio file or a video, often nothing came back. Now one plain sentence says that the agent cannot open it and asks for the same thing as text. Where the agent can already turn speech into text, it does so as before.

There is nothing to set.

## Archived messages give their space back

An Instar agent writes every Telegram message it sends into a file, so that it can later prove what it said and when. The file is like a notebook with pages of a fixed size. One message fills about one page.

After a while the agent moves the full text of old messages into an archive. In the notebook only a short line stays: message number so and so, sent at this time, text is in archive box 12. That is a good idea, because the notebook should stay small.

But the notebook did not get smaller. The short line stayed alone on its page, and nobody was allowed to write on the rest of that page. New messages always went onto new pages. On one machine 138 of 163 megabytes were such nearly empty pages, and agents reported the growing file 17 times in four weeks.

Now the agent takes the old line out and writes the short line in again. The notebook notices that a page has become almost empty, puts several short lines together on one page, and hands the free pages to the next messages.

Before the agent takes anything out, it opens the archive box and compares every text letter by letter. If one is missing or different, nothing is taken out of the notebook.

A notebook that is already thick does not become thin through this change. It only stops growing so fast. Making it smaller is a separate step.

To undo the change, revert it. Everything written in the meantime stays readable.

## A message that cannot be read gets an answer

You can write to an Instar agent in Telegram. Text, photos and documents reach it. But when somebody sent a voice message, an audio file or a video, nothing happened. No answer came, no notice, and not even a line in the log. The sender could only wait and wonder.

There are two ways in which a Telegram message reaches the agent. On most computers a small helper program, the lifeline, picks up the messages and hands them to the server. On others the server picks them up itself. The lifeline knew text, photos and documents, and it dropped everything else. The server could also turn a voice message into text, but it dropped audio files and videos.

Now the sender gets one plain sentence in the same topic: the agent cannot open the voice message, audio file or video, so it does not know what is in it, and asks for the same thing as text. One line is also written to the log, so that we can count how often it happens. Until now nobody could count it, because it left no trace.

Where the server picks up the messages itself, voice messages are still turned into text as before, and no such sentence is sent.

Some things stay as they are. People who are not allowed to write to the agent get no answer. Stickers, places and contacts stay silent. Words written under a video are not passed on, which is why the sentence asks for text. If somebody sends three videos at once, three sentences come back.

The agent still does not listen to voice messages that come in through the lifeline. That would be a larger change, because the helper and the server would have to pass such a file between them in a new way. This change only makes sure that nobody is left waiting for an answer that will never come.

There is no new setting, and nothing is stored or converted. To undo the change, revert it.
