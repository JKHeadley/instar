# A missing error report leaves the count unknown

A test process can stop after its last test passes and before it saves the number of unexpected errors. A new integration test checks that verification still fails and keeps the reason for the crash. It also checks that the missing report stays absent while a different process in the same run has a saved report showing zero errors.

The integration case runs the verifier with a synthetic child that omits only its own error report. It checks the failed exit, private error output, raw lane copy, confirmed zero on the unit lane, cleanup and logs.
