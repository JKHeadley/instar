# The first opening of a chat no longer waits two seconds for a machine that is late

## What Changed

A Telegram chat opened for the first time in the web page no longer stands still for two seconds when one of your machines is slow to answer. Its messages join the chat by themselves.

## What to Tell Your User

Nothing to do. When one of your computers is slow, its messages can appear a moment after the chat has opened.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The web page reads an opened chat again about once a second while a machine is still answering, at most ten times. The machine itself gets no second question while the first one runs. Six cases fail without the change. A machine that needs 1.1 seconds is read in three chats one after the other: each opens after half a second, the next read has its page, and it is never counted as silent. A machine that needs three seconds is in the second read of an app that asks again only once. Over real routes: the first opening names the late machine as still answering, and the next read brings its message. In the web page: a chat whose messages lie only on the late machine keeps loading, then shows them without a tap, also when the page's own quick read of its computer has answered before with nothing, and the page stops asking once every machine has answered. The real Telegram part and the real routes run from start to end in one case. The search for an old message, three pages back, while every third message lies on the late machine: it is found, the page asks a second time, and no message is missing. One more case holds what works today: the full wait for an app that does not say that it asks again.
