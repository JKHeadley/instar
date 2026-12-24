# The two longest tests start first

Before a change goes in, our main test machine runs all tests. The biggest part is about 4,900 files, and ten workers share them. Each worker takes the next file from one long line.

If you have ten helpers and a pile of jobs, you start the longest jobs first. If a two-minute job comes up last, one helper works on it and the others stand around waiting.

That is what happened here. The test tool does not know how long a file takes, so it guesses: big files first. Usually that is a good guess. But two of our files are tiny, because they borrow their content from another file, and yet each one takes more than two minutes. So they came up last.

On a rented test server we could see it: for the last half minute only these two were running. For our main machine we worked it out from its recorded times. It could be up to a minute and a half in which most workers have nothing to do.

With this change, these two files start first. All others keep their order. Every test still runs, exactly once, and none was made easier. If somebody renames one of the two files, a test says so, because otherwise the rule would quietly stop working.

We do not promise how much faster the whole check gets, because other groups of tests run at the same time and need the same computer. The next full runs will show it. Undoing it is one step, and nothing that is installed on anyone's machine changes.
