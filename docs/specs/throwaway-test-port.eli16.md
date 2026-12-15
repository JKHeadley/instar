# A separate local port for each temporary test agent

A development check starts an expired test agent and makes sure it stops immediately. One way the test checks this is by trying to open the local port the agent was configured to use. If something is still listening there, the check fails.

Every copy of this test used port 5677. Two copies on the same machine could try to check that number at the same time. One could see a busy port even though both agents had stopped correctly. An unrelated local program could also be using that number.

Each fixture now asks the operating system to choose a free local port. It closes the temporary listener and saves the number in the test agent's configuration. When the startup command finishes, the test tries that exact number again. If it is occupied, the test fails. The agent's expiry message and marker still have to appear, and a second startup must still exit successfully.

This reduces the chance of two checks interfering. It does not reserve the port while the command runs, so a different program could still acquire it. People using Instar have no settings to change.
