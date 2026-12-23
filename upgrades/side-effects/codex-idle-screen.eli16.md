# An idle Codex conversation is recognised again

You can ask Instar to run a conversation on another engine, for example to move it from Codex to Claude. Instar does not do that in the middle of work. It looks at the conversation's screen first, and it waits until nothing is running and no half-written text is in the input box.

To know that, it has to recognise the empty input box. A newer version of Codex draws that box differently. It now uses the full screen, puts a line above and below the box, and shows a shorter line of information under it. Instar only knew the older picture. When it saw the new one, it could not read it, and in that case it plays safe and says "busy".

So every conversation on the new Codex looked busy all the time, even when nobody was using it. On one computer four requested changes waited between 4 and 99 minutes, and not one went through by waiting. Someone had to restart the conversation another way or take the request back.

Now Instar also knows the new picture. It says "idle" only if several things are true at once: the box holds nothing but the grey hint text, the cursor stands at the start, the lines are where they belong, and no running work is shown above the box. If one of them is missing, the answer is still "busy".

The part that reads the box when messages are delivered is not touched.

To undo the change, revert it. Nothing is stored.
