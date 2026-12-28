# A changed promise is added as one line

The agent writes down what it has promised, so that nothing is forgotten. All these promises lie in one file. With time this file gets big.

Until now the server wrote the whole file again each time one single promise changed. Before that it also made a full copy in memory, in case the writing failed. With a big file this took about a quarter of a second, and longer when the disk was busy. In that time the server could do nothing else. On 27 December 2026 these stops came to 43.6 seconds within 55 minutes.

Now a change is one short line in a second file beside the first. From time to time the server puts the lines into the big file: at the first change after a start, after ten minutes, when the lines get long, and when it is stopped in the normal way.

In a trial with an invented file of the same size, one change took more than 100 thousandths of a second before and about 2 after.

Each line says which big file it belongs to, so old lines can never change newer promises. If a crash cuts a line off, only that line is lost, the log says so, and the file is kept. A backup always takes both files.

One thing to know: an older version of the program reads the big file only. After a normal stop that is everything. After a crash it would miss the changes since the big file was last written. Agents with few promises notice nothing: a small file is written as before.