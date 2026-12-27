# On a busy Mac the server starts in the class for applications

Your agent has a server that runs all the time. Every message, every conversation and the app go through it. It does most of its work one step after the other, on one line of work.

On a Mac that is also used for building and testing, many programs want the processor at the same moment. macOS then has to decide who goes first. Until now it treated the server like every other background program. So the server often stood in the queue behind builds and tests, although it wanted to do only a few thousandths of a second of work. While it waited, no conversation got an answer.

We counted this over one day on such a Mac: the server stood still about 800 times, together about 24 minutes. In less than a fifth of that time it was computing. The rest was waiting.

macOS has a class for programs a person is waiting for, and a small program of its own that starts another one in this class. The server is now started this way. In a trial on a busy Mac, a program with small pieces of work waited together 0.7 to 0.9 seconds within 12 seconds in the ordinary class, and practically not at all in the other one.

The programs the server starts, for example the sessions and the tests, stay in the ordinary class. So nothing else is pushed forward.

If macOS should refuse, the server starts exactly as before, and its status page says so. On Linux and Windows nothing changes.

There is nothing to set. We count again after the first full day. If the waiting does not get shorter, the change is taken back.
