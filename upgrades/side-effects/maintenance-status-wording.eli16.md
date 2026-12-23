# Why the maintenance report can be unavailable

An ordinary agent can tell you what a planned restart would do without restarting anything. If the maintenance service is unavailable, the agent cannot read that report or check whether the machine is locked. Both requests used to say that only a development agent could help. That explanation became inaccurate when the read-only checks became available to everyone.

The two replies now list three possible reasons. Maintenance may have been switched off, the agent may have been created for temporary work, or startup may be incomplete. For example, the restart report can be ready while the lock reader is still starting. The reply alone cannot tell you which happened. An unavailable lock reading also tells you nothing about whether the screen is locked.

The rollout list now tracks the check for a stuck machine, the invitation to enable maintenance and the Restart now control separately from the read-only reports. Those three features still require a development agent. Adding them to the list gives reviewers a place to track the evidence they need before considering wider use. It does not turn on a restart or change anyone’s settings.
