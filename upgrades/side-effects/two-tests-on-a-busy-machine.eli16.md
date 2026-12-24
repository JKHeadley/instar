# Two tests that were too strict on a busy machine

We test every change on machines that do many things at once. Two of our tests were impatient. Each of them starts a small helper program and expects it to be ready within a fixed time.

Alone, these helpers are ready in less than a second. But when thousands of tests run at the same time, starting any program can take many times longer. On 23 December each of the two tests gave up too early twice. The second try was good every time, so nothing was broken. Still, such a stumble costs something: when the same test stumbles twice in a day, we do not trust that result for the next change.

The first test now waits longer when the machine is busy, using the same rule as many of our other tests. The second test checks that a helper takes less than five seconds. That limit stays, but the test may now measure up to three times. A helper that is really too slow is too slow every time and is still caught. We tried that with a helper slowed down on purpose.
