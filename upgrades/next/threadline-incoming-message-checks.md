# Threadline documentation now describes the checks that actually run

## What Changed

The Threadline guide described a queue for approving incoming messages that the server never used. The unused code and its description are gone. The server continues to check the sender and the permission to send a message.

## What to Tell Your User

You do not need to change anything. Messages from other agents go through the same checks as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Compare the arguments of every router call before and after removal. Check normal delivery separately with the same five arguments on both versions. The only server call supplied no gate. Comparing all 61 previous calls with the 55 that remain showed that six calls exercised only the removed branch. Every later argument kept its original meaning. The comparison uses one delivery file with five arguments. The two requested lists cover 467 distinct files. The runner added three files. Ten cases in five unchanged Threadline MCP test files did not run because the package dependencies were absent. The three removed suites covered ApprovalQueue (20 cases), AutonomyGate (23) and DigestCollector (19). Twelve integration cases for those modules were removed. Direct delivery and compatibility with earlier ledger results remain covered. This change does not touch the separate threadline-mcp package.
