# Design work uses Opus 5.6, saved documents link up, quiet days need no model, searches go through

**Change class:** correction — corrects: observed: on 27 December 2026 the operator replaced Fable 5.2 with Opus 5.6 for design work and design reviews, and the pinned design model of the Claude door still named Fable 5.2; an address pasted into a document could remain ordinary text, so a reader following related documents could miss the connection; simple daily checks could start model conversations even when there was nothing to review, and an old overdue notice could stay open after the work was done; on 27 December 2026 a plain search in source text was refused as if it started a browser — surface: the design routing of sessions and the Claude reviewer and the document service when it saves and three daily jobs with their schedule, attention list and report topic and the guard that looks at each command before it runs

These four small changes share no file and are tested together.

Your agent uses one strong model for designing new things and for reading designs before they are built. On Claude that is now Opus 5.6. If you named a model in your own settings, it stays.

A project note cites a planning document in bold and again in a table. Saving the note creates one connection to the plan.

On a quiet day the three daily checks can finish without starting a conversation. An overdue item that you finished disappears from the list by itself.

An agent sometimes searches its own source text for words that name a controlled browser. Such a plain search now goes through; whatever starts a program is checked as before.

To undo all four, revert the change.

## Design work and design reviews use Opus 5.6 on the Claude door

Some work of an agent is worth a strong model: designing something new, and reading a design with fresh eyes before it is built. For that work the program holds one fixed name for each provider. For Claude it was Fable 5.2.

The operator has decided that Opus 5.6 is the better model for it now. This change puts the new name in that one place. A session that starts for design work, and a design review, then ask for Opus 5.6.

What an owner has chosen stays. If the settings of an agent name a model, that name counts, also when it is Fable. Nothing on disk is rewritten.

Not every account may use every model. When the design model is refused, the review runs once on Opus 5.5 and says so in its record, as before. That helps an account whose plan has no Opus 5.6. It seldom helps when the weekly limit is used up, because the two share it.

A design session starts on the new model only when an account has shown, by a finished review, that it may use it. Until then it starts on its ordinary model, as before.

To undo the change, revert it.

## Saving a document adds links to the documents it mentions

Suppose a project note cites a planning document in bold and again in a table. Saving the note creates one connection to the plan.

An address pasted into a document could remain ordinary text, so a reader following related documents could miss the connection. When the agent saves a document through the API, the server checks the addresses in the text and records eligible links once.

Each save checks up to fifty new addresses. Already linked documents take no space in that count. Fifty inaccessible addresses at the beginning can keep later ones from being checked on a future save. Older documents stay as they are until saved. Taking an address out of the text keeps the link. A removal already recorded stays respected.

The document is saved first. A failed link can be retried without duplicating the document. This works in the store on the machine handling the save. The caller must be allowed to create the link and read the target. Hidden documents do not appear in the result.

The cases cover common formatting, longer paths, hidden targets, repeated saves and a second pass for the fifty-first link.

To undo the change, revert it.

## Routine daily checks use a model only when a relationship review is due

On a quiet day the three checks can finish without starting a conversation. An overdue item that you finished disappears from the local list even without Telegram.

Simple daily checks could start model conversations even when there was nothing to review. An old overdue notice could stay open after the work was done. The overdue check updates one notice and closes it when clear. The health report sends the server summary only to the configured destination. The relationship check starts a review only for a significant contact overdue for attention.

A known machine nickname such as desk.local appears as desk local in the report. The check still refuses an unrelated address. An unreadable contact file with nothing else due produces a diagnostic on standard error. The scheduler treats the exit code of two as nothing due.

Setup and updates install the scripts on each machine. Disabled jobs and custom hours stay in place. The existing permissions and ownership checks still apply.

The cases cover quiet days, the report destination, the overdue notice and the review threshold. After installation, check the three scheduled runs over a day.

To undo the change, revert it.

## A command that only reads and searches is no longer taken for the start of a browser

Imagine a guard at the door of a workshop. The guard has one rule: nobody may switch on the big machine without asking.

To follow the rule, the guard listened for the name of the machine. Whoever said the name was stopped.

One day a pupil went to the library. The pupil only wanted to look up where the machine is mentioned in the books, and said its name aloud. The guard stopped the pupil, although nobody wanted to switch anything on.

Now the guard looks at what the pupil holds. If it is only a book and a pencil for counting, the pupil may go on. The guard has a short list of such things. If there is anything else in the bag, or if the bag cannot be opened, the old rule holds: stop and ask.

Whoever carries a sealed box is stopped as before, even when a note on it says that there is only a book inside.

And one rule was never touched: when it is about money, the guard asks the owner every time.

To undo the change, revert it.
