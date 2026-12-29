# The tree of conversations is complete at any size, and one browser test waits

**Change class:** correction — corrects: observed: on 28 December 2026 a trial of the code with 401 invented chats gave a tree that called itself incomplete and an empty list of chats without a project, and so did 21 chats in one place, and on 28 December 2026 one browser test was red in two hourly runs of main in a row and green in the next, with the same page in all three — surface: the tree of conversations that the phone of the owner and the dashboard read, and the test runs of the program

These two small changes share no file and are tested together.

Your chats can be shown as a tree of projects and groups. Until now that ended at 400 chats, or at 20 in one place, and the app kept its plain list. Now the server reads the whole tree once and hands it over page by page, and every chat is there exactly once. On every page the server asks again whether you may see all of it. If something was taken away in the meantime, it stops and the app starts from the front. An older app goes on as before. There is nothing you have to do.

A browser test ended a sign-in right after opening the page. On a slow computer the page had not counted its saved messages yet, so its lock screen did not mention them and the test failed. Now the test waits until the page has counted. The page itself does not change, and no message was lost.

To undo both, revert the change.

## The tree of conversations is complete at any size

Your chats can be shown as a tree. Projects stand at the top with their chats inside. Then come your groups, and then the chats that belong to nothing.

The server made this tree in one piece, and one piece may not grow without end. So there was a limit: 400 chats in all, and 20 in one place. With more than that, the server said that the tree was not complete, and your app kept the plain list. That is honest, but it is of no help: whoever has many chats needs the tree most.

Now the server reads the whole tree once and hands it over page by page, like a book. Your app puts the pages together. Every chat is there exactly once. If something changes while the pages are read, the app still gets one tree that fits together, and sees the change the next time.

On every page the server asks again whether you may see all of it. If something was taken away in the meantime, it stops and the app starts from the front.

An app that knows only one page works as before.

You do not have to do anything.

To undo the change, revert it.

## The lock screen test waits until the page has counted

The dashboard keeps a message that could not be sent yet. If the sign-in ends meanwhile, the page shows its lock screen, and that screen says that saved messages are still waiting.

A test plays this through in a real browser: it writes a message without a connection, ends the sign-in, and reads the lock screen. On 28 December 2026 it failed in two hourly runs in a row and passed in the next, although the page was the same.

The reason is the order of two things. The page counts its saved messages only after the server has answered it once. The test ended the sign-in right after opening the page. On a slow computer that came first. The page then had not counted yet, so its lock screen could not say that something waits.

Now the test waits until the page has counted, and only then ends the sign-in. To prove it, the first answer was held back for three seconds: without the wait the test fails, with it the test passes. The page itself does not change, and the message was never lost.
