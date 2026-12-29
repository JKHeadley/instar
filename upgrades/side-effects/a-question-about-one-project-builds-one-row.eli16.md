# The pause every three minutes

The agent follows some of its projects closely: every three minutes it goes through them and looks whether one of them is stuck. The first question for each is simple: is this project parked?

To answer it, the server built the complete list of all projects, picked out one row and threw the rest away. Every row of that list needs a look into the project journal, and that look reads the whole journal from start to end. So a handful of followed projects led to the same journal being read dozens of times, one after the other. In that time, about one and a half seconds, no page loaded and no message moved on. And it would have become longer with every new project and every new line in the journal.

Now the question names its project, and the server builds only that one row. The answer is the same.

One shortcut was left out on purpose. It would have been even shorter to remember the journal for two seconds. But the round itself writes into it, and its next step would then have judged by something already out of date. So every question still reads the journal as it is at that moment.