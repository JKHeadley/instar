# Search all conversations on the web, a daily look at allowances, a faster project list

**Change class:** capability — ladder: not applicable: the page uses a search the server already offers and adds no switch, the daily forecast was asked for on every installation and can be switched off on its own, and the list of projects only answers sooner

These three small changes share no file and are tested together.

You can now search all your conversations on the web page. Type a word, press Search, and tap a message to open the conversation at that place. If one of your machines did not answer, the page tells you, so you know that something may be missing.

If you use several accounts, your agent now records every morning how much of each allowance you are likely to use, and creates a planning entry if there is none. It chooses no account, signs in nowhere and sends no chat message. You can turn off the daily review.

The list of your projects and the page with their numbers held your agent up for about half a second, because it read the same journal again for every project. Now it reads the journal once for the whole answer. What the pages show stays the same.

To undo all three, revert the change.

## Search all conversations on the web page

A family keeps many notebooks. Somebody remembers that a cake recipe stands in one of them, but not in which one. So all notebooks have to be opened, one after the other.

There is a helper who has read every notebook and could answer at once. But there was no bell to call him. This change puts a small bell on the table.

You say "cake" and ring the bell. The helper brings a list: these pages speak of cake. The word is underlined on each one. You point to a page, and the notebook opens at that very page.

If one notebook is in a room that is locked just now, the helper does not say "there is nothing". He says: "I could not look into the notebook in that room."

The helper shows you only the notebooks that you may read. When you leave the table, he takes his list with him, so that the next person does not see what you looked for.

To undo the change, revert it.

## A daily forecast of account allowances

An allowance can expire unused or run out early when nobody opens the forecast.

The morning job records weekly projections for agents with multiple accounts and creates a planning entry if one is missing. The script reads the forecast at 8:15 each morning by default. It skips unavailable forecasts and installations with fewer than two accounts. An installation keeps a custom schedule or an explicit choice to disable the job.

The earliest upcoming weekly reset determines which account can receive an unused allowance notice. When its reading is stale, the next account cannot take its place. Other provider, credit and sign-in notices remain independent. The job leaves account selection, sign-in and existing plans alone. It sends no chat message.

Each run has one minute to finish. The daily record and any planning entry it creates stay on disk after the job is disabled. Disabling the job stops new entries.

To stop new entries, disable the daily job. Existing records remain available.

## The project list reads the progress journal once

The agent keeps a journal of how its projects are getting on. The list of projects and the page with their numbers both need something from it: how closely each project is being followed right now.

Until now they asked project by project, and every question read the whole journal from the beginning. With one project nobody notices. With many projects the same journal was read many times in a row for one single page. While it reads, the server can do nothing else: a message, another page or a tap had to wait about half a second.

The journal also grows every day, so the wait would have become longer by itself.

Now the server reads the journal once at the start of such an answer and uses that reading for every project in it. When the answer is finished, the reading is thrown away, so the next page is as fresh as before.

What the page says does not change. If the journal cannot be read, every project shows that as unknown, as before.
