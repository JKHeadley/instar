# Stand-in Programs Inside Our Source Tree Are Known to the Mac Too

Some of our tests need a pretend program. When a brand new program file is started on a Mac for the first time, the Mac checks it for harmful software and asks Apple about it over the internet. The start waits for the answer. The Mac does this for one file after another, so on a slow evening many tests stand in one queue.

We already have a way out: a pretend program can be a link to a little script that the Mac has seen before. That script reads the instructions lying beside it. Text files are not checked, so nobody has to wait.

Four test files could not use it. Their pretend programs must lie in a folder that belongs to our own source code, and there a guard forbids deleting anything. The helper that makes the links always wanted to delete the old file first, even if there was none. So it was stopped at the door.

Now the helper looks first. If there is no old file, it does not try to delete one. That is a single line. The guard stays exactly as strict as before.

Three of the four tests pretend to be the program that controls the screen. Their instructions are written in another language than the little script can read, so the script hands them on to the right reader at once. What the pretend programs say and do is the same as before, word for word, and every test still checks what it checked before.
