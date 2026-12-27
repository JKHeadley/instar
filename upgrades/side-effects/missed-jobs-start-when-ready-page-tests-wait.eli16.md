# Missed jobs start once the server is ready, and two page tests wait for the last frame

**Change class:** correction — corrects: observed: on 27 December 2026 a scheduled job did not start at its time after a server start, and at the next start it was made up before the server was ready and failed; on 27 December 2026 a full test run was red although every case in it had passed — surface: scheduled jobs after a start of the server and two tests of the document page

These two small changes share no file and are tested together.

After a restart your agent makes up missed work only when it is really ready, and the first run after a restart is no longer lost.

Two tests of the document page wait for the last moment of the page before they clean up.

To undo both, revert the change.

## No scheduled job is lost around a server start

Your agent does some work by the clock, like a baker who puts the bread in at five every morning. Now and then the agent restarts, for example for an update. That takes less than a minute.

Two things went wrong around such a restart. The baker looked at the list of missed bread after five seconds, but the oven needed half a minute to get hot. The bread went into a cold oven and was spoiled. Now the baker waits until the oven says it is hot. If it never does, he starts after five minutes anyway.

The second thing was sneakier. When the baker set his alarm for the first time after a restart, he looked at the clock twice: once to see how long to wait, and once to see which hour comes next. If the hour struck just between the two looks, he set the alarm for the hour after. That bread was never baked, and nobody noticed. Now he looks once and keeps it.

And if the bread's own time comes while he waits for the oven, he bakes it once, not twice.

To undo the change, revert it.

## Two page tests wait for the last frame of the page

The agent can show documents on a page. Several tests open that page in a small test browser and look at what it does.

The small browser cannot do everything a real one can. For example, it does not know how wide the screen is. So each test brings a stand-in that answers this question, and takes it away when it is done.

When the page has been drawn, it puts the comments in their places one moment later, in the next frame. On a busy machine this moment could come after the test had already taken its stand-in away. The page then asked for the width of the screen, nobody answered, and an error appeared. It belonged to no test, but the whole run counted as failed, although every single test had passed.

This happened on 27 December 2026. Such a failure costs a repeat of the run and somebody's time to find out that nothing was wrong.

One of the three tests that open this page already waited for that last moment before cleaning up. Now the other two do the same. The tests check the same things as before, and the page itself does not change.
