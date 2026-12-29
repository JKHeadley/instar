# A Hanging Download Ends After a Minute, Then Tries Again

Before GitHub can test our code, each of its machines has to fetch a copy of it. Usually that takes seconds. Now and then the line goes quiet: the machine is still connected, nothing arrives, and nobody hangs up. It is like holding the phone while the other side has walked away.

Git has a rule for that: if less than one megabyte a second arrives for a whole minute, hang up. The step that fetches the code then dials again, up to three times. We had already given this rule to the jobs that had hung before. Then the build hung, and the build did not have the rule, because we had only repaired the places where it had hurt.

Now every job of our two test workflows has it. In one of the files it stands once at the top. In the other it stands beside each download, because one of our own checks does not allow a setting for that whole file, and for a good reason: such a setting could quietly change how that check itself behaves.

A slow download that keeps moving goes on as before. And the test that reads these files now looks at every download, so a new job without the rule turns it red.
