# 21 Test Files Start Programs the Mac Already Knows

Many of our tests need a pretend program, for example a pretend "curl" that answers without using the network. Until now such a test wrote a brand new little program for each case and then started it.

On a Mac that costs more than it looks. When a program file is started for the very first time, the Mac checks it for harmful software and asks Apple over the internet whether it knows this file. The start waits for the answer. The Mac does this for one file after another, never two at once. One full test run causes about a thousand such questions. On a slow evening each answer takes a third of a second, and then all tests stand in one long queue.

The way out has been in our code for two days. The Mac only asks about new files. So the pretend program becomes a link to one little script that the Mac has already seen. That script does one thing: it reads the instructions lying beside it and follows them. The instructions are just text, so nobody has to ask about them.

This change moves twenty-one more test files to that way. They are the ones that cause the most questions. One of them also copied three real scripts for every case; it now copies them once and links to that copy.

Each test still checks what it checked before. The pretend programs say and do the same as before, word for word.
