# The picture test lets the last frame of the page run before it cleans up

We have a test for the page that shows a document. It checks that a picture appears above its caption. The test does not use a real browser. It uses a simulated one, and that one does not know how to answer the question "how wide is the screen?". So the test puts in a small stand-in that answers it.

When the page has drawn itself, it asks the browser for one more moment, to put the comments in their places. In that moment it asks for the width of the screen again. The test was sometimes faster: it was already finished and had taken its stand-in away. The page asked, nobody answered, and an error came up.

The odd thing is that every single test had passed. The error came afterwards, outside of any test, and still made the whole run red. That happened on 24 December 2026 in a run of our main version. Somebody then has to look what is wrong, although nothing is wrong with the program.

Now the test waits for that last moment of the page and cleans up afterwards. This takes a few hundredths of a second. What the test checks stays the same, and nothing in the program changes.
