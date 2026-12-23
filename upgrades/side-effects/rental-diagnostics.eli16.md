# Finding where a rented test run stopped

When a test run uses a rented computer, a helper starts the work and asks for updates. In one run, the rented computer started testing but the helper stopped. The team could see that the test run was incomplete. It could not tell whether the helper had stopped on its own or was still waiting for a reply.

Now the worker records when the helper exits, which step it reached, how long it ran and whether it received a signal to stop. The computer answering requests records the step it reached, the time taken and a short reason if the request failed. For example, a timeout has a different label from a connection that closed early.

Those details stay on the computer that recorded them. The log leaves out messages, passwords, test reports and raw error text. A successful exit still needs a valid test report before the change can pass.
