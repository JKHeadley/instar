# The search for who said something finds messages that use a short form such as VM: side effects

**Change class:** correction — corrects: observed: a question about virtual machines never found the message that calls them VM, because the search left out every word under four letters — surface: GET /attribution/find, the search a person or an agent starts

Tier 1. Runtime file: src/core/attribution/sourceLookup.ts (the words of a question, their weight, the number shown without a ranking, and the split of the time between the two model questions). Test file: tests/unit/attribution/findSources.test.ts, tests/integration/attribution-routes.test.ts.

- **Harm removed.** A person asked who set something up and used the long name. The message that answered it used only the short form. The search showed other messages every time, and never that one.
- **Smallest change.** One file. Short forms in capitals count as words, and three more messages are shown when no model picked any, chosen by how many wordings share their words. No prompt, no rule about who counts as sender and no setting changes, and no further model call is made.
- **Left out on purpose.** Short words that nobody writes in capitals, and short forms that are ordinary words, such as IT; the automatic check of quotes, which keeps its own way; and messages that share no word with the question or with the model’s rewordings of it.
- **Over-block and under-block.** None. The search stops nothing.
- **Failure.** As before. A late rewording leaves the words of the question alone, and the answer says so. A late ranking leads to the word matches.
- **Does the server wait?** The same fourteen seconds for both model questions together. The first may take three quarters of them, because without it no short form is suggested; the second gets the rest.
- **Layer and authority.** The model keeps its say about the order. Who may see a message is decided before, by the same check as today. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer picks its candidates with the same words. A computer with the older version still leaves short forms out until it is updated, and its answer stays valid.
- **External surfaces.** One sentence is added to a warning of GET /attribution/find, and up to six suggestions come instead of three when no model picked any. No new route, field or setting.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: with the installation; no setting has to be changed. It works wherever the search itself is on

## Seen before

- **Searched:** how the words of a question are chosen, every user of that list, and the open changes that touch the same file.
- **Found:** the rewording model already offers the short form each time it was asked. The list of words then dropped it, and a word from a single rewording could fill the three places that are shown.
- **Differs:** the short form is kept as a word of its own. The list without a ranking keeps its first three and adds up to three more.

## Constitution check

One completed run on 1 January 2027 on this record, 113 standards, two possible points, answered here:

1. **Recall Is by Meaning, Not by Word-Match** (a message without a shared word, and short forms such as IT). The model rewords the question first, and the search looks for those words too. This change lets more of its suggestions count: the short forms were thrown away before. A message that shares no word with the question or its rewordings is still not found, as today, and the answer says that nothing found proves nothing. A short form that is also an ordinary word is not searched, as today: a trial with it filled the list with messages that only contained the word "it". The other words of the question still lead to the message.
2. **Judgment Within Floors** (six messages at most, three of them chosen as before). The list showed three; it now shows up to six. The first three stay so that no message that is shown today is lost. Six is a choice, not a measured limit: each message takes up to six hundred signs in the answer. The model still chooses from forty. A seventh message can be found with a name, a place, a day or a conversation, and the answer now says so.

## Framework generality

No framework difference. The rewording comes from the model of whichever engine the agent has. An engine that offers no short form leaves the search as it was.
