# Two tests that stumbled over what came before

Our product never sends the same message twice within a quarter of an hour. To do that it writes down what it has sent, in a folder. That is useful for people, because nobody likes to get the same message again.

One of our tests sends a message and checks that it goes out. It always sent the same words, and it kept its notes in a folder that every test run on the computer shares. When two test runs followed each other quickly, the second one found the note of the first and said: this was sent already. So the test failed, although nothing was broken. Today that cost a whole test run of eleven minutes.

Now this test gets a fresh folder every time, and throws it away afterwards.

The second test waited for a small file and read it at once. Sometimes the file was there but still empty. Now it waits until there is something in it.

Both tests check the same things as before, and the product itself is not changed.
