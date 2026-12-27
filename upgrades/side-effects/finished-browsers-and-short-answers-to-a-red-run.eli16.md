# Every agent closes the browsers it finished with, and a red file at GitHub asks only for itself

**Change class:** correction — corrects: observed: on 26 November 2026 a computer was overloaded, with browsers nobody managed among the causes, and on 26 December 2026 a page with text typed into a frame was read as holding no unsent text; on 27 December 2026 at 05:04 a red run at GitHub named one test file and started a full check of main by day — surface: the browser clean-up of agents other than the development agent, and its check for unsent text and the check of main on the coordinating machine

These two small changes share no file and are tested together.

Your agent sometimes opens browser windows for its work. Until now most agents left them open. Now every agent asks its own finished windows to close, once and never by force. A window with text that was not sent stays open, and your own browser is never touched.

GitHub tests our main version too. When it reports one failed test, our own computer runs just that test again. Lately it ran all tests instead, for about half an hour. Now the small question stays small, and the full test comes at night by the clock.

To undo both, revert the change.

## Every agent closes the browsers it opened and finished

Change class: correction — corrects: observed: on 2026-12-26 a page with text typed into a frame was read as holding no unsent text; and on 2026-11-26 an owner had to restart an overloaded computer and named unmanaged browsers as one reason — surface: the browser clean-up of agents other than the development agent, and its check for unsent text

Your agent sometimes opens a browser window to look something up or to fill in a page. When it is done, the window stays there. One window is no problem. Twenty of them make a computer slow, like a desk on which nobody ever puts anything away.

One agent has been tidying up after itself since Christmas Day. All the others only wrote on a list what they would put away. With this change, everybody tidies up.

There are strict rules. The agent puts away only what it took out itself and wrote down. Your own browser is never touched. The window is asked politely to close, once, and never forced.

And it looks before it tidies. Is there text that somebody typed and has not sent? Then the window stays. Is a file still being loaded? It stays. Did somebody touch the mouse in the last five minutes? It stays. Can the agent not tell? Then it stays too.

While trying this out we found a hole. Some pages have a small page inside them, for example a box for paying. Text in such a box was overlooked. Now the agent looks into the box, and if it is not allowed to look into it, it leaves the window open.

If you do not want this, one setting makes the agent only write its list again.

## A red run at GitHub asks only for its own files

Our main version is tested in two places. We test it ourselves, once a day at night, with everything we have. GitHub tests it about once an hour on its own computers.

Sometimes GitHub says: this one test failed. That does not have to be true for us, because its computers are different. So our own computer runs just that test again. This takes about a minute.

This morning it did something else. It ran all tests, which takes about half an hour and keeps the computer fully busy. The reason was an old rule: if a full test is due anyway, turn every small test into the full one. By day a full test is nearly always due by that rule, because it counts landed changes. But we had already decided that the full test is done by the clock, at night.

Now the small question stays small while the clock takes care of the full test. If the named test fails on our computer too, the full test follows at once, as before. And on a computer that has never done a full test itself, or where no clock is set, nothing changes.

What could go wrong? Someone might take the small test for proof that everything is fine. So a test makes sure that after it none of our records about the main version has moved, and that the full test still comes at its hour.
