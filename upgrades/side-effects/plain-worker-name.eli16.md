# Test Workers Stay Off the Mac App List

When we test our program, a computer starts about five thousand small helper programs, one for each test file. Each helper gives itself a name tag, for example "number three".

On a Mac this has a side effect that nobody expected. A program with such a name tag is put on the list of open apps, like a browser or a calendar. Other programs on the Mac watch this list. Each time a helper comes or goes, they read the whole list again and ask about every entry. With thousands of helpers in ten minutes this kept almost three of the computer's processor cores busy, only with reading a list. A browser that nobody used caused the larger part. It is closed now, but almost one core is still lost.

Now each helper keeps its name tag in its own pocket. It still knows its name, and a test that asks for it gets the same answer. But the Mac no longer hears of it and puts nothing on the list. That should give the tests this last core back, also when somebody opens a browser there again. The first big run afterwards will show it.

This happens only in the big official test runs. If somebody starts tests by hand, the name tags stay visible, because our watchdog uses them to see that a test is still running and must not be stopped.

What could go wrong? If a future version of the test tool starts its helpers in another way, the small file might not be loaded any more. Then a test turns red and says so. If the small file itself has a problem, the helper simply starts as it did before. Nothing in the program that people use changes.
