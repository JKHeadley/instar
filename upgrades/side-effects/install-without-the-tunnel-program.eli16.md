# Every Test Run Stops Fetching A Program It Never Uses

Before we test a change, the test computer makes itself a fresh copy of everything our program needs. One of these things is a small helper program that lets people reach their agent from outside. It is fetched from the internet again for every single test. It is 20 megabytes, more than half of all that a test loads.

No test ever starts that helper. The tests that speak about it only check our own part. So we carry a big box into the room each time and never open it.

That was never a disaster. No test has failed because of it. But one computer made this copy 690 times in a week, and on a day when it may have to work over a mobile phone, each test would use up a piece of the phone's data.

Now the test computer simply leaves that one download out. Every other part is set up exactly as before; a test compares that word for word. If an older version of our program is tested that does not know this trick, everything is fetched as it used to be.

For people who use Instar nothing changes: when they install it, the helper is fetched as always, because they need it. We checked it the direct way: all 221 test files that mention the helper pass on a Mac where it was never loaded.
