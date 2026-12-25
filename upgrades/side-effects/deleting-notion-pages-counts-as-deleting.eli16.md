# Deleting Notion pages counts as deleting

An agent can work in outside services, for example in Notion. Before each step that changes something, a guard looks at it: is it reading, writing, changing or deleting? Can it be undone? The more dangerous a step is, the sooner it asks the owner.

The guard reads the name of the step. It looks at the first word. For most services that works, for example "delete draft". The Notion connector puts its own name first: "notion-delete-pages". The guard saw "notion", did not know the word and took the step for a small change that can be undone.

It is like a night watchman who looks only at the first word on a delivery note and lets the wrecking ball through because the note begins with the name of the company.

Now the two delete steps of Notion are on a list. The guard at the agent and the server use the same list, so they cannot disagree.

An owner who once allowed the agent to change things in Notion has not allowed it to delete. So the agent may ask once more. That is meant.

What does not change: every other step in Notion and in all other services, how things are counted, and the rules that say what is dangerous.

To undo the change, revert it.
