# By day, main is checked elsewhere

The program has a very large set of tests. After changes land, the whole set runs once more on the finished result. That check takes more than half an hour and keeps a computer busy.

Until now it ran on the same computer that serves the apps. While it ran, the apps stood still about three times as long as otherwise. At night nobody minds. By day somebody is waiting.

GitHub runs the same set about once an hour anyway. So between seven in the morning and eleven at night we wait for its answer. If it is green, that counts. If it is red and names test files, we first ask those few files here, because sometimes a test fails only there. That takes about a minute. If they fail here too, the full check runs here at once.

Some things must not happen. Silence is never green: without an answer for two hours our computer runs the check itself. An answer about an older state does not count. A test that could not even start does not count either. And when the result is known to be broken, nothing new goes in until a later run is green, as before.

A few tests only work on a Mac, and GitHub leaves them out. Every single change still runs them on one of our Macs before it lands. The combination of two changes is seen by them at night.