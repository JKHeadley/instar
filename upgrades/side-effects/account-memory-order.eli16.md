# A test that failed by chance

When a conversation is closed and opened again, it should stay on the account it used last. One test replays that story: a conversation starts on account A, moves to account B, is closed, and comes back. It must come back on B.

The program finds the last account by looking at which closed session started most recently. In the 66 saved session records we looked at, no two sessions of one name started at the same time. The test starts them so quickly that two can carry the same start time, down to the millisecond. Then the program cannot tell which one came last, and in about half of those cases it finds A. The test then fails although the change being checked did not cause it. This happened once, and the whole check had to be repeated.

The test now gives each closed session its own start time, one second after the one before. The program itself stays as it is. If two real sessions of one name ever started in the same millisecond, it could still pick the older one.
