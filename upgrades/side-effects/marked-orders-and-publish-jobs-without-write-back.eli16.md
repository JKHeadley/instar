# An order between sessions is marked by its sender, and two publish jobs write nothing back

**Change class:** correction — corrects: observed: on 26 December 2026, in the order store of a running agent, nearly every order was a guess read out of a time in a letter, and the sessions that gave orders had never received a morning list; a publish run ended red after npm had taken the package, on 20 and 28 October and on 26 December 2026 — surface: orders between the sessions of one agent, sent with POST /messages/send and the publish workflows of threadline-core and instar-witness

These two small changes share no file and are tested together.

The sessions of an agent write letters to each other. Until now a letter that only named a time was kept as an order, so real orders were lost among guesses. Now a letter is an order only when its sender says so with one extra field, and late orders come back every morning to the session that gave them.

Two jobs publish small packages on npm and wrote the new number into our project afterwards. When another change landed in the same moment, that failed, and the run looked broken although the package was out. The jobs now take the next free number from npm and write nothing back.

To undo both, revert the change.

## A time in a letter between sessions no longer files an order

An agent often works in several sessions, and these sessions write letters to each other. If one gives another a task with a date, that is an order. The agent keeps it, reminds the one who owes it, and brings it back to the one who gave it when it is late.

Until now the agent also guessed. If a letter only named a time, it filed an order. But most such letters are reports: "the run ends at ten". Nobody had given an order there. The guesses piled up, the few real orders were lost among them, and the number of open promises looked far too high.

Now a letter is an order only when the sender says so, with one extra field that holds the date. If the date is wrong, the letter is refused before it goes out, so the sender can put it right. If the letter goes out but the order cannot be kept, the answer says so and why. The order remembers which letter it belongs to and keeps the beginning of its text.

A second fault goes as well. The session that gave an order was meant to get a short list of late orders every morning. It never came, because the agent held it back when the name of the session was not proven, and between its own sessions it never is. Now the list goes out. On the first morning it can be long, because late orders have piled up.

Nothing is deleted. The old guesses end by themselves within seven days.

To undo the change, revert it.

## Two npm publish jobs no longer write their number back to main

Two small packages of ours, threadline-core and instar-witness, are also published by themselves on npm, the public shelf for such packages. A small job does it for each of them.

Every version there has a number, and a number can be used only once. Until now the job sent the new version to npm first and then wrote the new number into our own project.

That second step failed whenever another change of ours landed in the same moment. The run was then shown as failed although the package had gone out. It happened on 20 October, on 28 October and on 26 December.

For instar-witness it had a second effect. Our project still says 0.3.0, and npm has had 0.3.1 since 28 October. The next publish would have offered an old number, and npm would have refused it. A small repair of 6 November has been waiting for that reason too.

Now nothing is written back. Each job asks npm which number it has and takes the next free one. The number in our project is only a lower limit: if a person sets a higher one by hand, that one is used.

If npm does not answer, the job stops and says so.

Because the jobs write nothing any more, they also lose the key that could write to our project. The job of instar-witness can now publish only from our main line, and it is ready for npm's safer way of signing in, without a stored key.

What stays: the number in our project will normally be older than the one on npm. That is intended, and nothing else reads it.
