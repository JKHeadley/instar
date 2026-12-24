# Two logs that keep more, and a watchdog that waits

**Change class:** correction — corrects: observed: on 23 December 2026 the freeze log of one server gave no line to 99 freezes in the hour before 11:10 Pacific and to 12 in the hour before 13:45, and said nothing until each hour was over; and 89 numbers on the maturation ladder, across 87 features, had no value because the shared evidence log covered 28.3 of 30 days; and from 19 to 23 December at least 11 Python scripts that were waiting on purpose were interrupted as stuck commands — surface: the log lines about server freezes, the readings that decide whether a feature on trial may advance, and the watchdog that ends stuck commands in sessions

These three repairs belong to different parts of the program and share no file. They are tested together, because one long test can serve all three.

## The freeze log says what it leaves out

The server does most of its work in one line, one thing after another. If one thing takes a second or longer, everything else waits. We call that a freeze. The server writes a line for each freeze and names the step that took the longest, so the cause can be found and repaired.

To keep the log short, it writes at most 60 of these lines an hour. After that it said nothing until the hour was over. On 23 December this happened at 10:32. In the next 20 minutes there were 50 more freezes, almost two minutes together, but the log looked as if everything were fine. One of us read it and drew the wrong conclusion.

The log now says so when it reaches the limit. And when such an hour is over, one line sums it up: how many freezes there were, how many seconds they took, how much of that the longest named step of each freeze took, and which five steps took the most.

The limit stays, so the log does not grow. The list of the last 50 freezes stays as it was.

## The shared evidence log keeps 16 files

Some Instar features are switched off, or only on trial, until they have shown that they work. While on trial, each one writes down what it did in a shared notebook. A scorer reads the notebook and asks questions such as: "In the last 30 days, how often was this feature wrong?"

The notebook has limited space. When a volume is full, a new one starts, and only the newest eight full volumes were kept. That was plenty while few features wrote in it. Now a volume fills in about three days. On December 23 the first volume was thrown away, and what was left reached back 28 days, not 30.

The scorer is honest about this. If pages are missing from the period it was asked about, and a missing page could change the answer, it gives none. So 89 numbers went blank at once, and the features that depend on them could not be judged.

The repair is to keep sixteen volumes instead of eight. At the present pace that is about 48 days. It costs at most about 80 MB more disk space on each machine. The scorer's careful rule stays exactly as it was, and no feature is judged more gently.

Volumes that are already gone do not come back with this change. A machine that has lost one gets its numbers back once the volumes it still has reach back 30 days.

## A waiting Python script is left alone

Instar has a watchdog that looks at the commands running in a session. If one runs for minutes and seems to do nothing, a small judge decides whether it hangs, and the watchdog ends it. That is good for a command that really hangs.

Some commands are quiet on purpose. A script may look every few seconds whether a build has finished, and sleep in between. For scripts written for the shell the watchdog knows this: it sees the "sleep" as a small program of its own below the script, and leaves the script alone for up to two hours. A Python script sleeps inside itself. Nothing below it shows that, so the watchdog took it for a hanging one.

In five days that ended at least eleven scripts that were only waiting. One of them was to report back before a server was ordered.

Now the watchdog looks into the Python command, or into the script file it names. If it finds a call to sleep, it leaves the script alone until it is two hours old, and judges it as before after that. A Python script without such a call is judged as before from the start. The price: a script that sleeps in one place and really hangs in another is noticed only after two hours. For a shell script that takes five minutes, because the watchdog can see there that the sleeping has stopped.
