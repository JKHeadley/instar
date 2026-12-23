# The watchdog leaves a waiting Python script alone

Instar has a watchdog that looks at the commands running in a session. If one runs for minutes and seems to do nothing, a small judge decides whether it hangs, and the watchdog ends it. That is good for a command that really hangs.

Some commands are quiet on purpose. A script may look every few seconds whether a build has finished, and sleep in between. For scripts written for the shell the watchdog knows this: it sees the "sleep" as a small program of its own below the script, and leaves the script alone for up to two hours. A Python script sleeps inside itself. Nothing below it shows that, so the watchdog took it for a hanging one.

In five days that ended at least eleven scripts that were only waiting. One of them was to report back before a server was ordered.

Now the watchdog looks into the Python command, or into the script file it names. If it finds a call to sleep, it leaves the script alone until it is two hours old, and judges it as before after that. A Python script without such a call is judged as before from the start. The price: a script that sleeps in one place and really hangs in another is noticed only after two hours. For a shell script that takes five minutes, because the watchdog can see there that the sleeping has stopped.
