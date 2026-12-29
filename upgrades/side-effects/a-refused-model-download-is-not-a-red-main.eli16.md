# Not tested is not the same as broken

Once an hour GitHub runs all our tests on the newest state of the code. Some of these tests need a small language model, files of about 90 megabytes, which is fetched from an outside host before the first test begins.

Sometimes that host refuses because too many people ask at once. Then no test runs at all. Until now the report still said that the main branch was red, as if a test had failed. Somebody then looked for a broken test, and there was none.

Now the report says what happened: not tested, the test model could not be downloaded. It also says that this is no proof that everything is fine. Anything that waits for a proof goes on waiting for the next run.

The rule is narrow on purpose. It applies only when the host refused the file, in exactly the words our own step writes, and when nothing else went wrong in that part of the run. If there is any other error, the report says red, as before. No test is left out and nothing is let through that was held before.