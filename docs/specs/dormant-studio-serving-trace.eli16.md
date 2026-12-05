# See what the Studio was doing when it stopped answering

When the Studio server stalls, a test can be interrupted and its result lost. We can tell when the health check stopped hearing back, but several independent operations could have held the server. One slow operation in a replay can explain part of a delay without telling us what happened in the real incident.

This change adds a recorder that stays off during normal use. For an approved incident investigation, an operator can turn it on once for at most twenty minutes. It records when a few named operations started and ended, such as reading message history or sending text into a session. It keeps numbers and fixed labels, including how long an operation took. It leaves message text, names, paths and errors out of the record. The file remains local and is unavailable through the project’s File Viewer.

The recorder stops when the operator removes its local permission, the time is up, or the file reaches its limit. A restart invalidates the previous permission. If the server stops before a record is written, a missing record cannot tell us what happened, so the separate health watcher remains important. The signed release, the restart and the decision to turn the recorder on each have their own approval. The recorder does not decide where tests run or how messages are delivered.
