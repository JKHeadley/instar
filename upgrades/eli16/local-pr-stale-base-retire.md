# A test that can no longer count is stopped and restarted on the new main

When the main line moves while a change is being tested, and the files under that test are now different from main, the result could never be used to merge. The test line now notices this, keeps the change's place in line, stops the old test, and starts a fresh one on the new main as soon as the old one has finished stopping. If the files did not really change, or it cannot tell, the test keeps running. The owner can also stop one exact running test from the console; it is not restarted by itself, and the change can be asked for again.

A published version can change the version numbers and collect hundreds of upgrade notes while another change is being tested. The verifier keeps that test running if it can account for every release edit. Before using the result it checks that combining the change with the new version would introduce exactly those same edits. If it cannot prove that, it requests another check.
