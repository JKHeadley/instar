# Checking the standards registry offline

Two tests read the full registry of rules shipped with the project. One compares what the command and the library understand. The other checks the families of rules, their audits and the Root article. Both used to ask GitHub for the current main revision. A connection problem could make both fail even when the files were correct.

The tests now give the command the local checkout as a fixed reference. They require the Root and check that the result describes a local test input. A missing article or a stale audit can still fail the test.

Using one checkout cannot prove what changed since the last trusted revision. Separate tests compare deliberately different copies. The production check still has to establish the trusted revision independently. A local test report cannot replace that check. There is no setting to change on any machine.
