# Background Codex calls no longer fill the disk with saved sessions

Instar uses Codex in two ways. One is a real conversation or a job, which you may want to open again later. The other is a very short question in the background, such as "is this message clear enough to send?". It gets one answer and is over.

Codex saves both in the same way. For each short question it stored a whole session, and the question itself several times. On one computer that came to about 9,000 new sessions a day, and the files had grown to 28.7 GiB. Nobody ever opened them.

Codex has a switch for this: do not save this call. Instar now uses it for the short background questions.

There is one exception. Some agents have only a single Codex login and no pool of accounts. Such an agent finds out how much of its Codex allowance is used by looking at the newest saved session. If it finds nothing recent, it plays safe and stops starting new work. If its own background questions were no longer saved, it could stop itself for no reason. So for those agents nothing changes.

There was a second trap. Instar keeps a book of how many tokens it uses. For each background call that book waited for the saved session, to compare the two. A session that never comes would leave an open entry, thousands a day, and all open entries are looked at again and again. So Instar no longer announces a session for these calls. In the normal mode their tokens are still counted, from the call itself.

What gets lost: in that book, these calls are no longer listed under the login that served them. Another list still has the account of each call. Two rarely used settings lose a little more. With the plain call mode switched on, the tokens of these calls are not counted at all. With the live reading of usage limits switched off, a login without conversations shows an older reading.

Old saved sessions stay where they are. To undo the change, revert it. Nothing is stored.
