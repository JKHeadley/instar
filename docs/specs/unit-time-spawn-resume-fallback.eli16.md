# ELI16: the resume-fallback test stops waiting out a real 3-second startup pause

When Instar starts a session it waits 3 seconds before checking that the session came up. Three tests sat through that pause for real, about 9 seconds in all, and two other tests checked "nothing went wrong" after only 0.2 seconds, before the check had even happened. Now a pretend clock moves past the pause, so the slow tests finish at once and the two quick ones look after the check has really run.
