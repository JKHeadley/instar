# A cost page and a warning say what they count

**Change class:** correction — corrects: observed: on 25 December 2026 the start of the server warned about enabled jobs that lack grounding, and most of the named ones were direct scripts that never start a model; the three percentages under "What is measured" cover 30 days, but stood beside the total of the chosen day without a period; a row of the breakdown showed a dollar amount without saying that part of its tokens have no price and are not in it — surface: the log line "Grounding audit" at every start of the server and the coverage strip on "What thinking costs" and "Where the tokens went" on "What thinking costs"

These three small changes share no file and are tested together.

When its server starts, your agent warns about jobs that lack a note telling the model who it is. The list also held jobs that are only small programs and never use a model. Those are now left out, so the list is shorter and every entry can be acted on. No job was changed, and all jobs run as before.

On the page "What thinking costs" you choose a day or a week, and the totals follow. The three percentages under "What is measured" do not: they always look back over 30 days, and the page did not say so. It now names the exact dates beside them. The percentages themselves have not changed.

On the page "What thinking costs" you can open the total by machine, engine, model and conversation. Tokens of models without a published price are not in the dollars, but the rows did not say so, and an amount could look complete when it was not. Such a row now has a second line with the number of tokens that are left out.

To undo all three, revert the change.

## The warning about missing grounding counts only jobs that start a model

A job can carry a short note called grounding. It tells the model that does the work who it is and what it may trust. When a job has none, the server writes a warning at its start, so that somebody adds it.

Some jobs are only a script, a small program. The scheduler runs it directly, and no model is involved. Such a job has nobody who could read the note. The warning named these jobs all the same. On one installation, on 25 December 2026, most of the named jobs were scripts. It is like a list of drivers without a licence on which most entries are bicycles.

Now the warning leaves scripts out and says so in its last sentence. On the same list only jobs that start a model remain.

The lower number does not mean that somebody added the note to the other jobs. They are only no longer counted. A note that is written down wrongly is still refused, for scripts too. Which jobs load, and how they run, does not change.

To undo the change, revert it.

## The usage page says which days its coverage covers

The dashboard has a page that shows how many tokens your agent uses. You can choose a day, a week or a longer time, and the totals follow your choice.

Further down, three percentages say how much of the use could be measured. These always look back over 30 days, whatever you choose. The page did not mention it, so they looked like figures for the chosen day. It is like a shop receipt for today with last month's discount printed at the bottom and no date beside it.

Now one line says "The three percentages cover Nov 25 to Dec 25." The dates come from the same answer as the percentages. If the answer names no dates, the page says nothing about them and does not guess. The percentages themselves are unchanged.

To undo the change, revert it.

## A cost that leaves tokens out says so in its row

The dashboard shows how many tokens your agent uses and what they would have cost at list prices. You can open the total step by step: by machine, by engine, by model, and so on.

For some models there is no published price. Their tokens are counted, but they add nothing to the dollars. The top of the page says so. The rows further down did not, so an amount there looked complete when it was not. It is like a bill that lists ten dishes, charges for nine, and does not mention the tenth.

Now such a row has a second line, for example "610k with no published price, not in the cost". It uses the same words as the top of the page. A row whose tokens all have a price looks exactly as before, and no amount has changed.

To undo the change, revert it.
