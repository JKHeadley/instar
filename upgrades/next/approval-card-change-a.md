# Tool approval requests reach the owner's chat during setup, with a plain card

<!-- bump: patch -->

## What Changed

During setup, a tool request goes to the owner's private chat when an adapter is configured. Without one, a new tool request is refused. Before, every tool request in setup was refused before the chat was tried. The one-action card now shows one plain sentence that names the action and its target instead of the tool's raw input. The exact input stays on the request and in its hash, so an approval still covers exactly that action. The dashboard shows the exact request behind "Show the exact request". What counts as an approval does not change.

## What to Tell Your User

While approvals in the app are still being set up, my requests to use a tool now reach your private chat, and each card says in one plain sentence what I want to do. Names can be shortened. Match the code on your card to the dashboard request and open "Show the exact request" before you reply. You still approve by typing the reply.

## Summary of New Capabilities

None.

## Evidence

Unit tests cover the setup carrier with and without an owner chat adapter, a repeated request, and the plain sentence for a peer message, a pull request and other tools. The route tests find the card by its plain sentence and expect the chat request in setup.
