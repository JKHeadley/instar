# Talking to someone who has already left

One of our tests starts a small helper program and hands it a note. In one case the helper has nothing to do, so it leaves at once without reading the note. That is correct.

Usually the test hands over the note quickly enough. On a very busy computer it was too slow: the helper had already left. Handing a note to someone who has gone causes an error, and that error belonged to no particular test. So the whole run of more than ninety thousand passed tests was called a failure.

Now the test accepts that the helper may have left. It still checks what matters: did the helper finish properly, and what did it answer?

We also added a test with a note so large that it can never be handed over in time. Before this change it caused the error on every try. Nothing that is installed changes.
