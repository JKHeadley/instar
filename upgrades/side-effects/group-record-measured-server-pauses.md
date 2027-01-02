# Side-Effects Review — Instar logs measured calls during server pauses

**Change class:** capability — ladder: entry: monitoring.blockingDiagnosis

# S2722 · Record measured calls during server pauses

When the server pauses, Instar records how much of the pause overlapped calls it measured. This helps rule out suspected causes. Some or all of a pause can remain unexplained.

The diagnostic becomes a default. Explicit settings, including off, take precedence. A server that uses Git over the network writes two log lines per such call. The diagnostic sends no notification.

An induced delay was attributed correctly, and measured overhead was well below the graduation limit. In real pauses the diagnostic ruled out measured calls as a full explanation and named no cause.

The lifecycle test reads the default from settings. Source inspection and a running server check cover the server's use of that setting.

## Framework generality

The diagnostic runs in the server across frameworks.

## Constitution check

The January 1 conformance run checked 113 standards and found one missing item. The package now includes the empty operator-question list. The December 31 Codex and Claude readings found the drill, cost and real-gap criteria met. Rules 72 and 94 are kept by the graduation evidence. No waiver was used. The Chief of Staff authorized the rollout.

## Second-pass review

**Reviewer:** echo-constitutional-alignment. Source PASS d810c8ea on 0d4c2615. The aa2123b8 head adds one spec sentence. The carried patch was read again in the package.

## Rollback

Set monitoring.blockingDiagnosis to false and restart to turn it off. Reverting the release alone may leave the saved default in place.
