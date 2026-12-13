<!-- bump: patch -->
## What Changed
Scheduled jobs and other background sessions no longer put their prompt on the command line of the program doing the work. For Claude and Codex, the prompt is now written to a private file. The program reads the file as its input, and the file is deleted before the program starts. Before, the whole job prompt could be read by any program on the same computer for as long as the job ran.

Separately, the agent now makes sure the terminal manager that hosts its sessions is never started by a launch that carries a secret. That manager keeps the command it was started with for its whole life, so a secret in that command stayed readable until it stopped. Now, when none is running, a clean one is started first. The agent then confirms that it is up and will stay up. If it cannot confirm that, the launch is refused, rather than letting the launch start the terminal manager with the secret in its command.

## What to Tell Your User
Your scheduled jobs' instructions and the agent's access key are now kept out of your computer's list of running programs. Nothing else changes.

## Summary of New Capabilities
No new capability. Job prompts pass privately, and the session host never starts with a secret in its command.

## Evidence
Unit test `tests/unit/headless-prompt-off-argv.test.ts`:
- a real shell run shows the prompt delivered on input, its file and folder removed before the program starts, and no prompt in the program's arguments;
- Claude and Codex launches carry no prompt text;
- with no session host running, a clean one is started and confirmed;
- when a clean session host cannot be confirmed (it fails to start, exits at once, or does not answer), the launch is refused before it runs, and its private prompt file is removed.

The existing spawn tests pass with the prompt read from the file. On an isolated test socket, the session host's command stayed clean after a launch carrying a test secret.
