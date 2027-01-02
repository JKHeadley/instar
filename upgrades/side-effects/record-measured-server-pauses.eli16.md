# Instar logs measured calls during server pauses

When the server pauses, Instar records how much of the pause overlapped calls it measured. This helps rule out suspected causes. Some or all of a pause can remain unexplained.

The diagnostic becomes a default. Explicit settings, including off, take precedence. A server that uses Git over the network writes two log lines per such call. The diagnostic sends no notification.

An induced delay was attributed correctly, and measured overhead was well below the graduation limit. In real pauses the diagnostic ruled out measured calls as a full explanation and named no cause.

The lifecycle test reads the default from settings. Source inspection and a running server check cover the server's use of that setting.

The record can show that measured calls explain only part of a pause. For example, a short recorded call cannot explain why a server stopped responding for several seconds. The remaining time may need a separate investigation. The agent also retains the existing sleep and recovery decisions. Owners can turn this diagnostic off. Set monitoring.blockingDiagnosis to false and restart to turn it off. Reverting the release alone may leave the saved default in place.
