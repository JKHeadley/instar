The watchdog looks after sessions and stops a command that hangs. Some commands only look as if they hang: they wait on purpose, for example a small loop that looks every 15 seconds whether something is ready. The watchdog knows these and leaves them alone.

Each time it did so, it wrote a line into the server log. It looks about every half minute, and many sessions wait at the same time. So on one machine this line came 5,963 times in 3 hours and 13 minutes, a fifth of all lines. The log has a size limit: when the server starts and the file is over 5 MB, only the newest 1 MB is kept. The more such lines there are, the sooner a real message is gone.

Now the line is written once for each waiting command and each reason. If the reason changes, it is written again. Which commands are left alone, and for how long, is the same as before. The watchdog still looks at each of them every time.
