# Say what went wrong, and wait a little longer

One of our tests signs in with a passkey in a real browser, then signs out and cleans up. On a very busy computer it sometimes fails. Tried again on its own, it passes each time, but that costs a minute.

Last night we taught this test to say why it failed. We forgot one place, and the next two failures happened exactly there. We know that the sign-in itself had worked. We think the cleaning up afterwards took too long, but the test did not say so.

Now that place speaks too. And one step in the browser may take thirty seconds instead of twenty. Thirty is the most our browser helper allows, and we leave that limit as it is.

If the test fails again, its message will show whether the cleaning up went wrong. It will not yet say which step of it; that would need another change. Nothing that is installed changes.
