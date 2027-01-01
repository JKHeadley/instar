# A slow computer no longer resends a chat, and resumed Codex mail is confirmed

**Change class:** correction — corrects: observed: On 31 December 2026 an open chat and the list of names were sent whole again each time one computer was slow for a moment, and once more when it was back.; Letters to a Codex conversation that was resumed two days after it began were never confirmed, although they stood in it. — surface: chats and the list of names in the apps and letters between agents to a resumed Codex conversation

These two small changes share no file and are tested together.

A newsagent asked every few minutes whether there was a new paper, and whenever one delivery van was late he got the whole pile again. Now he hears that it is still the same paper. When there is a new page, or a van has really broken down, he is told at once.

A postman wanted to check whether a letter had been put into the diary of a guest. He looked under the day the guest last checked in, but the diary was filed under the day it was begun. Now he looks there too, because that day is printed on the cover.

To undo both, revert the change.

## A chat is not sent again because one computer was slow

An open chat asks every few seconds: is there anything new? The app sends along a mark of the answer it already has. If nothing is new, the server says so in a few bytes and the app keeps what it shows.

An agent can run on several computers, and a chat is put together from all of them. When one of them needed a moment longer, the server took its last known rows and noted that this computer was still on its way. The rows were the same, but because of that note the mark was a new one. So the whole chat was sent again. A second later the computer was back, the mark changed again, and the chat was sent once more. On a slow connection this used up a large part of the line, and nothing on the screen changed.

Now the server looks closer. Is this the answer the app already has, only with one computer still on its way? Then it says that nothing is new.

A new message, a new name or a changed right still comes in a whole answer, also while a computer is slow. If a computer really fails, the app hears that too.

One case stays as it is: the list of all conversations also says whether it is complete, and that does change while a computer is on its way. That list is still sent whole then.

To undo the change, revert it. Nothing is stored.

## A letter to a resumed Codex conversation is confirmed as arrived

Agents write letters to each other. A letter counts as arrived only when it really stands in the conversation of the receiver. So five minutes after handing it over, the server opens the conversation file and looks. If the letter is not there, it is handed over once more. If that fails too, the sender is told.

Codex keeps its conversations in folders, one for each day. A conversation stays in the folder of the day on which it began, even when it goes on for a week.

The server looked in the wrong place. It took the day on which the session was last started, and searched that folder and the ones beside it. For most sessions that is right. But when a conversation is resumed two days or more after it began, its file lies further back. The server found nothing there and could not say whether a letter had arrived.

We saw this in a running system. The letters had all arrived, but none was confirmed. No harm came from it that day. The danger is the other case: if the session had ended before it read a letter, nobody would have noticed. It would not have been handed over again, and the sender would not have been told.

The number of a Codex conversation contains the moment at which it began. Another part of the program already reads the day from it. Now the check does the same and looks in that folder too. The folders around the last start are still searched as before.

Nothing changes for people on the screen. While a Codex session is still running, a letter that is not in the file yet gives no answer, as before, because Codex writes it down only at the end of a step. Agents learn a little more reliably whether their letters arrived.

A test with invented files shows it: without the change the conversation is not found, with it the server finds it.
