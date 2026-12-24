# A machine keeps its lasting address, and the log stays readable

**Change class:** correction — corrects: observed: on 2026-12-24 a machine announced a throwaway tunnel name of 07:58 that no longer existed, although its lasting name answered, and the history sync of another machine with it failed about 100 times an hour; on 2026-12-24 one repeated line about sessions with an unknown command was 31 percent of one server's log, 9,476 times in 3 hours and 13 minutes — surface: the public address a machine announces to the other machines of its agent; server log, session liveness check

These three changes share no file and are tested together. The first gives the other computers an address that lasts. The second writes a repeated log line only once. The third gives a sign-in test one more chance when the browser stays silent; it changes no program.

## One fresh passkey proof when Chrome does not answer

One of our tests checks a sign-in with a passkey. It starts a real Chrome browser, empties the browser's memory, and only then opens the sign-in page. That order matters: nothing from an earlier visit may help the sign-in along.

On our fast test machine, Chrome sometimes does not answer the request to empty its cache. The test waits 30 seconds, gives up and turns red. Run once more on its own, it is green. This happened in two of three full runs this morning. Each time costs about a minute, and once it also set off a full check of our main version that was not needed.

This morning we had already raised the waiting time from 20 to 30 seconds. That did not help enough, and more is not allowed.

So the test now does what the test next to it has long done for the start of the browser. If exactly this request stays unanswered, it closes the browser and makes the whole check once more with a fresh one. It may do that once. If it happens again, or if anything else goes wrong, the test is red at once, as before. What the test checks about the sign-in is not changed.

We do not hide it either. Each time the second chance is used, one line goes into a small log on that machine, so we can still count how often Chrome stays silent. The likely reason is that the machine is very busy, but that is not proven.

## A machine announces its lasting name, not a throwaway one

An Instar agent can live on several computers, and they need to find each other. So each one tells the others its address, a bit like leaving a phone number.

There are two kinds of public address. A lasting name stays the same for years. A throwaway name is made up when a tunnel starts, and it is gone when that tunnel ends. A tunnel is a way for a computer at home to be reached from outside.

On one computer the lasting name was looked after by a program outside the agent. The agent did not take that into account. It opened a throwaway tunnel as well, and gave the others that name. It was like handing out the number of a phone booth although you own a phone. When the tunnel had ended, the others kept calling a dead number, about 100 times an hour, while the lasting name would have answered.

Now the lasting name is given out in this case.

One case stays as it was on purpose. If the agent itself looks after the lasting name and that fails, the throwaway tunnel is its spare. Then the lasting name is the dead one, and the spare address must be given out.

The agent does not test whether an address answers. If somebody has entered a lasting name that nothing serves, the others would now be given that one. Their addresses inside the home network are not affected.

To undo the change, revert it; nothing is stored differently.

## An unknown program in a session's window is named once

The server keeps a log. When something goes wrong, that is where one looks first. The file has a size limit: when the server starts and the file is over 5 MB, only the newest 1 MB is kept.

At every check the server looks which program runs in the window of each session. It knows Claude Code by name. For any other program it writes that the program is unknown and that the session counts as alive. For sessions that run Codex or Antigravity this is quite normal. But the line was written at every check of every such session: 9,476 times in 3 hours and 13 minutes on one machine, 31 percent of the whole log. So real messages fell out of the log much sooner.

Now the line is written once for each session and program. If another program appears in the same session, that is written too. Whether a session counts as alive is decided exactly as before.
