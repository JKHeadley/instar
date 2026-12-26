# A plain stop works with a full stop, and three small things work as they should

**Change class:** correction — corrects: observed: on 25 December 2026 the installed version let a test session run on after "Stop everything." while no model answered; with a blank page or an error page of Chrome in front, every call of the browser script that runs code failed with "Invalid URL", also the one that would open another page, reported on 7 December 2026; the helper that keeps an agent reachable wrote the same nine lines into its log 218 times in 1,130 seconds, although only the time in them had changed, reported on 8 December 2026; a message with a destination machine and session but no agent name was saved before the sender learned that delivery had failed, reported on 18 December 2026 — surface: the words that stop a session at once and the browser helper for Chrome on a Mac and the log file of that helper and the answer to a request that sends a message

These four small changes share no file and are tested together.

When you told your agent "Stop everything." with a full stop, it could miss that if its model was not answering at that moment. A plain stop now works with a full stop, with exclamation marks and with the apostrophe of a phone keyboard, even when no model answers.

On a Mac your agent can work in a real Chrome window. When that window showed a blank page or an error page, every step failed until Chrome was started again. Now the agent can go on from there. It still stops when a page talks about a locked account or asks for a recovery code.

The helper that keeps your agent reachable wrote the same nine lines into its log every five seconds, and real events were hard to find. Now it writes a state once and again only when something has changed. A log file that is already large does not get smaller by itself.

When your agent sends work to another agent, it needs to include the name of the recipient. If it forgets, the service now explains what is missing before it saves anything.

To undo all four, revert the change.

## A plain stop works with a full stop

When you write "stop everything" to your agent, the session must end at once. That does not depend on any artificial intelligence: there is a short fixed list of plain phrases, and if your whole message is one of them, the session ends.

The list had a gap. It held "stop everything", but not "Stop everything." with a full stop. A person who types on a phone often ends a sentence that way. Such a message was not on the list, so a model was asked what it means. Most of the time the model says "stop". But when the model did not answer, your message was handed to the session like any other sentence, and the work went on.

We found this on 25 December 2026 by trying it on a test session with a model that fails on purpose. We know of no real person whose stop was missed.

Now every plain stop phrase is on the list in the ways people type it: with a full stop, with one, two or three exclamation marks, and with the curved apostrophe that phones put into "don't". The phone app and the web page use the same list.

What does not change: the whole message must be the phrase. "Stop the build." still does not end your session. And if you ask in your own words, for example "please leave that right now", a model still has to understand it. The surest way to stop remains the plain word: stop.

## A blank page does not block the browser

Your agent can use a real Chrome window, much like you do. Before it does anything on a page, it takes a careful look: does this page talk about a locked account, or does it ask for a recovery code? If so, it stops and thinks first. That look is a good thing.

To take the look, the agent also reads the address of the page. It cut the address into pieces, glued two of them together again, and then tried to read the result as an address once more. For a page on the web that works. But a new Chrome window often shows an empty page, and an empty page has no real address. The glued pieces made a word that is no address at all, and the look ended with an error.

So the agent could do nothing in that window. It could not even say: go to another page. That is like a door that opens only when you are already in the next room. The one way out was to close Chrome and start it again.

Now the agent reads the piece it already has and does not glue anything. On an empty page it takes the same careful look, finds nothing to worry about, and goes on. If an empty page does talk about a locked account, it still stops and thinks first.

To undo the change, revert it.

## An unchanged state is logged once

Beside your agent runs a small helper that makes sure your messages always arrive. It keeps a diary, so that one can look later what happened.

Every few seconds the helper checks whether it could send you an emergency note if the storage failed. The answer is nearly always the same as five seconds before. Yet it wrote the whole answer into its diary every single time: nine lines, twelve times a minute, all day long. Only the time in it was different.

That is like a night watchman who writes "the door is closed" every five seconds. After some weeks the diary has thousands of pages, and whoever looks for the one important sentence does not find it. The disk fills up as well.

Now he writes "the door is closed" once. If the door is opened, he writes that, and when it is closed again, he writes that too. No change is lost. He still checks as often as before; he only no longer writes down what everybody already knows.

The old, thick diary stays as it is. It only grows much more slowly from now on.

To undo the change, revert it.

## A missing recipient is named at once

A message can name both a machine and a running conversation. The service also needs to know which agent on that machine should get the message. A conversation name alone does not supply that information.

On 18 December a sender left the agent name out. The service accepted the other parts of the address and saved the message. When it tried to explain that it could not find the recipient, it used the missing name to compose the explanation. That step failed too. The sender was left with an error and a saved record of an attempt that could never reach its destination.

The router now checks the name before it writes the message. A sender who supplies only spaces gets the same guidance as one who omits the name entirely. The answer tells the sender where the agent name belongs and where to put the conversation name.

A supplied name still goes through the usual lookup. If no agent has that name, the service can still report exactly which name it tried.

To undo the change, revert it.
