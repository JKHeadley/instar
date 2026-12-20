# When a person calls out an agent failure

A serious failure should trigger more than an apology or a preference note. Instar already detects corrections. This change gives those detections a durable investigation process shared by agents, while leaving Echo's personal bug topics and intake queue alone.

A failure case keeps a small, secret-scrubbed record of the bad reply, the person's callout, the instructions and approvals behind it, the decisions made, and links to evidence. Facts that cannot be found stay marked missing. Ordinary preference corrections do not keep conversations. Failure capture works by default; people can turn it off. Automatic preference learning remains a separate opt-in.

The investigator asks whether the constitution lacks an adequate rule or an existing rule was not enforced. It can record that diagnosis before the repair is finished. It owns the work, links the normal product bug or action, and proposes any constitution amendment for the person's approval. It cannot grant itself authority to rewrite the constitution.

Cases remain open until evidence names an implemented repair and shows the original failure is prevented while legitimate behavior still works. The API requires both results, complete context and the current record version. The agent must actually perform the checks; typing a successful receipt cannot make an unrun test real. Repeated complaints reopen the case and retain the earlier closure evidence.

The investigator can see cases across the agent's machines. Scrubbed evidence and its full revision history are copied through the existing authenticated journal. Current reads and changes go to its original holder; if that holder is unavailable, complete copies remain readable with a clear stale label. Copies cannot authorize closure writes. If that machine is unavailable, the answer is unknown, never a claim that the agent has no cases.

The scheduled investigator can reserve up to three cases per run. On updated machines, each reservation lasts 30 minutes. An attempt counts only when the investigator opens the case. If the worker never starts, the reservation expires and the case keeps all its remaining attempts. After three unused reservations in a row, the scheduler waits a day before trying that case again so other cases get a turn. Older workers that claim a case directly still spend an attempt immediately.

After three unsuccessful attempts on the same occurrence, automatic investigation pauses. The case and its repair work stay visible. A new occurrence starts a fresh count. An investigator can also resume the case with new evidence recorded on it. Restarting the server leaves the count unchanged.

The regression examples cover handing group setup to the person, assuming a locked screen prevents input, and saying an approved change awaits review without a link. Passing process tests does not declare those underlying incidents repaired. This change does not alter the constitution or the existing authority of outgoing-message checks. Justin has authorized completing and merging this infrastructure fix once its checks are green.

The current-main repair preserves notification and retry-controller work merged
since this branch was opened. It also declares the investigation POST writes in
the existing write-domain registry and documents the independent feature settings:
turning off preference promotion does not turn off serious-failure capture. To
turn both off, explicitly disable both settings. The regression fixtures now do
that, while the existing default-on tests still exercise automatic capture. The
full verifier runs the rebased merge tree before this change can merge.
