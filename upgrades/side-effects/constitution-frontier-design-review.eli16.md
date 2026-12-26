# Strong models design and review, efficient models build: the plain version

An agent can work with several models. Some are stronger and dearer, others are fast and cheap. For a long time the owner's wish was clear: use the strongest one for plans, designs and reviews, and an efficient one for the building itself. But that wish stood only in a note, and nothing made the agent follow it.

In November a plan for an app was written by the building model in one short pass. Nobody reviewed it, and it was sent to the owner for approval.

This change writes the wish into the rule book as an article. It says three things. Plans and designs are reviewed on the strongest model the agent can reach. Building runs on the efficient one. And before the owner is asked to approve a design, the request says which models wrote it, which ones reviewed it and what each of them found.

If the strongest model cannot be reached, the work does not stop. It runs on the usual model, and the request says so first.

Nothing in the program changes with this text. One part already works today: a session that is started for design work goes to the strong model. The command for a review, the record of who reviewed what, and the hold for requests without such a record are still to be built. The article describes the finished state.

Four of the six lines of the article are word for word what the owner approved. From one line two internal conversation numbers were taken out, and one line now says which parts work today and which are still to be built. The owner sees both before the change can land.

To undo it, revert the commit.
