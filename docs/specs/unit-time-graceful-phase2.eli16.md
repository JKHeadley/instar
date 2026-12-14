# ELI16: the graceful-updates test stops waiting out a real 2-second pause

Before Instar restarts itself after an update, it pauses 2 seconds. Six tests in one file waited through that pause for real, about 12 seconds in all. Now they move a pretend clock past it, so they finish at once and check exactly the same things.
