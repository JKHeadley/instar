# Old wishes, old follow-ups, resting sessions and new requests are handled right

**Change class:** correction — corrects: observed: observed on 26 December 2026: most of the listed lasting decisions from older conversations did not stand before the agent after a compaction; many had been restored from an older record, and the text left restored messages out; observed on 26 December 2026: a server answered nobody for two minutes and 24 seconds during its start, while it archived 694 old follow-ups in one go; counted on 26 December 2026: of 587 "may be stuck" verdicts in one agent's own watcher record since 22 November 2026, 400 could be checked, and in all 400 the session, always a Codex session, had ended its turn and was waiting for its next message; on 26 December 2026 no recorded request had an owner or a project, and a new one waited for them until the daily review at night — surface: the text an agent gets after a long conversation is condensed and the server answers right after its start and the watcher of quiet sessions and the request record names the responsible session and the project at the next tick after a request comes in

These four small changes share no file and are tested together.

When a conversation gets long it is condensed, and the agent gets a short text with your lasting wishes in your own words. Older messages that had been lost and were restored were missing from it. Now they stand there too, with a note that they are restored, and three dots show where only a part of your message is quoted.

Your agent can tidy up old follow-ups that nobody has touched for weeks. It did that in one go while it was starting, and with a long list it answered nobody for more than two minutes. Now it begins five minutes after the start and takes 25 at a time.

Your agent watches sessions that have been quiet for a while and tells you when one may be stuck. Codex sessions that had simply finished and were waiting for the next message were reported too. Now the watcher looks at their screen with the reader made for Codex. A session that really hangs is still reported, and so is every case it is not sure about.

When you ask your agent for something, it writes the request down. Which session is responsible for it, and which project it belongs to, was only filled in at night. Now that happens within about ten minutes.

To undo all four, revert the change.

## Lasting wishes that were lost and restored stand before the agent again after a long conversation is condensed

When a conversation gets long, it is condensed, and the agent forgets the exact words. So it gets a short text with your lasting wishes, in your own words.

Some of your older messages were once lost from the store and later restored from an old record. The agent could search them, but the text left them out. So you could have said something clearly in September, and after a compaction the agent no longer had it in front of it.

Now such a wish stands in the text as well. Its line says "restored from an older record", so the agent knows that it is old. Newer words of yours stand above it. A message from another person, a text you only forwarded, or a message whose sender is not known does not get in. Neither does a wish you have since replaced or taken back.

There was a second gap. Of a long message only the deciding part fits, and that part looked like the whole message. Now the line reads "Water the plant every day…". The dots say that more was written, and the number in front of the line leads to all of it. They stand for anything left out, also for a single question mark, minus sign or decimal point. Only spaces and the full stop that ends a sentence are not counted.

The dots take a little room. In a very full text one more old wish may be counted instead of shown; the text says how many are not shown and where to look.

Tried on copies of real conversations: most of the listed decisions were missing before, and nearly all stand there with this change.

What this does not do: it does not decide which old messages are lasting. They have to be marked first. Where nobody has marked restored messages, nothing changes. To undo it, revert the change.

## The clean-up of old follow-ups works in small portions and not during a server start

**1. Harm removed.** After a restart the server was silent for more than two minutes, because it was tidying up a long list of old follow-ups in one go.

**2. Smallest change.** The tidying starts five minutes after the server, and it takes 25 follow-ups at a time, one portion a minute.

**3. Left out.** No new switch, no other rule for what is old, no change to the archive.

## Why it took so long

Each follow-up that is put into the archive is also passed on to the agent's other machines. Before that, the server looks up what it last knew about this follow-up. Normally it uses an index, like the one at the back of a book. That index is only finished at the end of the start. Without it the server read the whole book again for each single follow-up, almost seven hundred times.

## Why waiting alone is not enough

With the index it goes fast, but then too fast: the notes for the other machines have a speed limit, and what comes above it is thrown away. In a trial about nine out of ten were lost. In small portions all of them get through.

## What already exists

The tidying, the archive (everything in it can be brought back), the passing on and the index.

## What is new

The later beginning and the portions.

## What could go wrong

A very long list takes about an hour instead of a moment. These follow-ups have not been touched for weeks, so that does no harm. A server that is restarted every few minutes would not tidy up; its list then stays as it is.

## What needs a decision

Nothing.

## A Codex session that has finished its turn is no longer called stuck

Your agent watches its working sessions. If one says nothing for half an hour, the agent looks at its screen and asks: is it working, is it waiting for the next message, or is it stuck? Only in the last case you get a message.

For sessions that run on Codex this went wrong. The watcher knew what a waiting Claude session looks like, but not what a waiting Codex session looks like. So it told you that a session may be stuck when it had simply finished its turn and was waiting. In one agent's own record 400 such messages could be checked, and in all 400 the turn had ended.

Now the watcher uses the reader for Codex screens that Instar already had. It looks before it presses anything. If the first reading gives nothing, it tries twice more. A waiting Codex session gets no key press and no message, and the watcher remembers it until something new appears on its screen. If the watcher is not sure, everything goes as before: a Codex session with a half-written line, an open question, a running turn or an unreadable screen is still reported. Sessions that run on Claude are treated exactly as before.

To undo the change, revert it.

## A new request gets its responsible session and its project within minutes

An agent keeps a record of what its person asks for. A new request is recognised within seconds, but until now nobody stood behind it before the review at night: no session as its owner, and no project. The project stayed empty even when the request was written in that project's own conversation. Now the agent looks at a new request about ten minutes after it was written. It then names the session that is responsible, the project it belongs to, and a time by which something should have happened. If the person names a project in the request, that one counts; if not, the project of the conversation counts. If the conversation belongs to no project, the field stays empty instead of being guessed. Messages from the past, which the agent takes in only now, are still read in the review at night, so that they do not use up the day's share of reading. The person sees nothing new and is asked nothing.

To undo the change, revert it.
