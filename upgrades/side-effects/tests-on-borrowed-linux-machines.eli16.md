# A second change can be tested at the same time, on borrowed Linux machines

Before a change goes in, every test has to pass. One machine does that, one change after the other. While it works, the next changes wait, even when they have nothing to do with each other.

Buying another computer would be one answer. This is a cheaper one. A test file does not care whose machine it runs on, as long as somebody careful puts the results together.

So a second change can now be tested at the same time. Our own machine does everything that decides. It joins the change with the main line, builds it, makes the list of the tests and judges the result. Only the long part goes out, to ten Linux machines that the code host lends for a few minutes. Tests that need a Mac stay here, and so does every test that left something out over there.

The rule for the answer is strict. It can only help to say "all tests passed". If one file has no result, or two, or if nobody answers in time, the outside run counts for nothing, and the first machine tests the change as always. A fault over there never marks a change as broken.

Some changes never go out. That is the case when they touch the test machinery itself, a shell script, or code that belongs to macOS, because Linux could miss a fault that only a Mac shows.

The borrowed machines can read the code, which is public. They get no password and no key. The program that starts them uses the agent's own login and stops if there is none.

To undo the change, revert it.
