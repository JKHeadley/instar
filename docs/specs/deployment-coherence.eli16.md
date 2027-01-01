# Check the project before deployment

If you manage more than one project, a command meant for one can send an update to another. Before the agent runs a deployment, pushes code or publishes a package, it asks the local server to check the project. The change makes that conversation work consistently when you first install an agent and when you update it.

If the server confirms the project, the usual command checks continue. If the server reports a warning, the agent sees a reminder to check the project name and destination. For example, a conversation might have no project assigned yet. A warning cannot overrule another safety check. A clear refusal stops the command.

An agent can be running when its server restarts or its sign-in information changes. It can try once more after a short connection failure or use the current sign-in information after a refusal. If the server is simply away and gives no answer at all, the command goes on, because nothing was said against it. The agent then sees a reminder that the check did not run and looks at the project name and destination itself. If the server did refuse the agent, or gives an answer that makes no sense, the command stops. Check that the agent is configured, confirm the project and then try again. The check never sends the deployment itself.

Before setup creates an agent configuration there is no server to consult. For a configured agent, keep the installed command check and the software it calls together. If you restore an older version, restore its matching command check too.

If you open a copy of the project before setting up an agent, you will see a reminder to check the destination yourself. An agent that already has a designated home stops if its configuration is missing.
