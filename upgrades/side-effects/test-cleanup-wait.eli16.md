# A test that tidied up too early

Some of our tests start a small pretend program in the background. When the test is over, it tells that program to stop and then deletes the temporary folder the program was using.

Telling a program to stop and the program being gone are two different moments. There is a very short time in between. In that time the pretend program could still create its log file in the folder. The deletion had already made its list of what to remove, so it did not know about the new file. It then tried ten times to remove a folder that was not empty, and gave up with an error.

The test itself had passed. Only the tidying up failed. Still, the whole file counted as failed and had to be run a second time. That happened three times in the checks of our main code since 19 December, and once before that.

Now the tidying up waits until the program has really ended, and only then deletes the folder. That normally takes a few thousandths of a second. If a program refuses to end, the wait stops after about five seconds and the deletion goes ahead as it did before.

A new test starts a program that takes half a second to end, and checks that it is gone when the tidying up is finished. Nothing in the product changes. Only the tests do.
