# Instar can keep answering while Chrome’s download folder is slow to open

Before closing a Chrome window it opened on your Mac, Instar checks for unfinished downloads. If macOS held up that check, even unrelated requests could go unanswered.

Instar now gives the folder check to a separate process. If the answer takes more than five seconds, Instar leaves the browser open. Other folders can still be checked.

Suppose Robin asks a question just while that check runs. Before, the question could wait until macOS gave the folder free. Now the answer does not depend on it. The browser Robin no longer needs may stay open a little longer, and no download is cut off by mistake.

For the next hour, browsers that use the same folder stay open when they reach this check. After that, the next check can try again. Restarting Instar clears the wait.

To undo the change, revert it.
