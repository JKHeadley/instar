# Ten More Test Files Start Stand-in Programs the Mac Already Knows

Some of our tests need a pretend program. A test about the code host, for example, starts a little script that only acts as if it were the real tool and gives a prepared answer.

When a brand new program file is started on a Mac for the first time, the Mac checks it for harmful software and asks Apple about it over the internet. The start waits for the answer. The Mac does this for one file after another, so when many tests bring new files at the same moment, they stand in one queue. On a slow evening each answer takes longer, and then the whole test run takes longer.

We already have a way out, and other tests use it: a pretend program can be a link to a little script that the Mac has seen before. That script reads its instructions from a text file lying beside it, or hands them to the right reader when they are written in another language. Text files are not checked, so nobody has to wait.

This change moves ten more test files to that way. We tried it with more files, counted the checks before and after, and kept those where the count really went down. What each pretend program says and does stays the same, word for word, and every test still checks what it checked before. A few tests stay as they are, because they move or read the pretend program itself, and there a link would change what is tested.
