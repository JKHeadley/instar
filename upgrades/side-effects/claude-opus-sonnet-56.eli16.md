# Instar moves to Opus 5.6 and Sonnet 5.6

Anthropic released two new Claude models, Opus 5.6 and Sonnet 5.6. Instar keeps a fixed list of the models it will start, so that a typing mistake cannot leave a conversation on a model that does not exist. The new models were not on that list, so Instar refused them. The owner asked for both to be supported and used.

This change does four things.

- It adds both models to every list Instar checks, and gives each its own price, so usage reports do not mistake them for older models.
- It makes them the built-in defaults. A new agent starts on them without any setting.
- It moves agents that are already installed. When such an agent updates, a saved default of exactly Opus 5.5 becomes Opus 5.6. This happens one time. If the owner later goes back to Opus 5.5 on purpose, the choice stays. A default set to anything else is not touched.
- It lets the review of feedback changes run on Opus 5.6. Opus 5.5 is still accepted there, so machines that update at different times keep working together.

Some things stay the same. Opus 5.5 and the older models remain available. A single conversation that was set to a particular model keeps that model. A session that is already running keeps its model until it restarts. The built-in choices for heavy work and for design reviews stay on the Fable models; only an agent that had set one of those to Opus 5.5 itself moves to Opus 5.6 there.

An older Claude Code program also works with the new models. It prints a note that it does not recognise the name, and then answers normally.
