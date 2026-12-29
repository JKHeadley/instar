# User Intent Alignment, in plain words

Justin sends his agent far fewer messages than it sends him, so each of his messages matters a lot. He asked for a standing check that reads what he has asked for in every chat, groups the messages that are about the same thing, ranks them by what he said matters most, and compares each one with what is really happening, so nothing falls through the cracks. His example: he said many times that the Needs-you list was wrong, was told many times it was being fixed, and it still was not fixed.

## What exists today

Work cards are made when a session records a request. A scanner already notices when the agent promises something and records it as a promise. Project Momentum keeps projects moving and restarts stalled work; Project Alignment checks each project against its purpose. None of these ties Justin's repeated messages together or checks whether the thing he asked for is really live.

## What gets built

- **A list of requests that lives on the server, not in a session's memory.** Each time a verified person sends a message, a model (not a keyword list) decides whether it is a new request, a repeat of an old one, a check-in, or just conversation. Each request keeps where his words are, the chat, and every promise the agent made in reply, with its date. His words are locked with a key, so deleting a message removes them everywhere.
- **Pictures and voice notes are filed by what they show.** The model that sorts messages cannot open a picture. It used to guess, and often hung a picture on an unrelated wish. Now it waits for the agent's answer, because the agent did look at the picture, and sorts the message with that. The agent's words never count as the person's. If no useful answer comes within half an hour, the message stands as a wish of its own, marked "attachment not read", so nothing gets lost.
- **A review that checks the real result, not the activity.** A few times a day, and fully once a day, the agent checks each open request against what actually exists: is the change merged, released, switched on, and in the app build on his phone, and does the screen he complained about now look right? "Merged but not live" is shown as exactly that. Something only counts as gone when every source behind that screen answered. A page with a fitting title, or a screen that looks empty, never closes a request by itself: first somebody opens the proof of every part.
- **A ranking.** The Chief of Staff chat counts most, then project chats, then the rest; his own words like "top priority", repeats, check-ins and broken promises push a request up.
- **One message when something is stuck.** A stuck request gets one clear message to the session that owns it, with a link to his words, what was promised and what is missing. If that does not move it, it is handed to Project Momentum, which owns restarting and reassigning work.
- **One list of requests nobody has.** Sometimes a request belongs to a project that no session is working on. All of these stand in one list, the oldest first, and the Chief of Staff gets it once a day. A request leaves the list only when somebody has really taken it, or when the person paused the project.
- **Old messages are caught up quietly.** For a while the agent could not tell who its owner was unless a team had been set up, so it noted the owner's messages but made no requests of them. After the next start it goes through those messages again, a few at a time, and lists what was asked. Nobody gets a message about these old requests. If the owner writes about one again, it counts like a new one.
- **Lists nobody has to maintain.** Which projects and chats are being watched is worked out automatically.
- **Every request in its project.** A request that names no project is sorted into the one it plainly belongs to, chosen from the real list. If none plainly fits, it stays without one: a wrong project is worse than none.
- **Closed by an opened proof.** Much finished work ends in a page, a rule or an answer that no program can measure. So a session that did not do the work may open the proof of every part of a request and write it down: a link, a message or a pull request, newer than his last word. The request then closes as "checked by ..., not yet confirmed", and he sees it that day. One word of his opens it again. "Our own record says so" is no proof. When the pull request changed something people see, "it landed" is no proof either: the request stays open until an agent has used the thing and names the page or the message. Nobody asks him to try it, and what is closed already stays closed. Two kinds end without being finished, and they are counted apart: a later message of his took its place, or the thing can no longer be done, like something for a night that is over. A session that did not do the work writes down which message it was, or why the moment has passed.
- **A short daily summary for Justin**: the ten most important things not done, what he was told, and what is really true.

## What it does not do

It does not create cards, start sessions, or ask Justin to approve anything. When a stuck request needs more than one message, it goes to Project Momentum; until Momentum can take it, it stays on the summary marked "no handler". A reply in chat is never treated as an approval, and it never handles passwords or payments. Words only reach people who could already read them, and deleted words stay deleted.

## Why the new version is short

The first version grew to 17,600 words by designing other projects' work. This version keeps only the review itself and names the owner of everything else.
