# The server can answer other requests while the Context Budget page reads its records

## What Changed

Cut the same calculation into short pieces and let other requests through between them. Run one calculation at a time and share it between equal questions.

## What to Tell Your User

Opening the Context Budget page no longer makes other requests wait until all its records are read. You don't need to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, three planned comparisons fail. Other work gets no turn during a question over several conversations, two equal questions calculate twice, and a failure reaches only one of two waiting questions. The cases use invented conversations and count turns of the server, without a clock. One more case is green before and after: the answer of the route equals the direct calculation over the same records.
