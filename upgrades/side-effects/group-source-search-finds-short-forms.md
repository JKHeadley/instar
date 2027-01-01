- **Harm:** A person asked who set something up and used the long name. The message that answered it used only the short form. The search showed other messages every time, and never that one.
- **Smallest change:** one file. Short forms in capitals count as words, and three more messages are shown when no model picked any, chosen by how many wordings share their words. No prompt, no rule about who counts as sender and no setting changes, and no further model call is made.
- **Left out on purpose:** short words that nobody writes in capitals, and short forms that are ordinary words, such as IT; the automatic check of quotes, which keeps its own way; and messages that share no word with the question or with the model’s rewordings of it.

# Side-Effects Review — Group: the search for who said something finds messages that use a short form such as VM

**Version / slug:** `group-source-search-finds-short-forms`

**Change class:** correction — corrects: observed: a question about virtual machines never found the message that calls them VM, because the search left out every word under four letters — surface: GET /attribution/find, the search a person or an agent starts

## Summary of the change

The search counts short forms in capitals as words, and shows up to six messages when no model picked any.

## Composition

The single member is upgrades/side-effects/source-search-finds-short-forms.md, with its plain record upgrades/side-effects/source-search-finds-short-forms.eli16.md and its release fragment upgrades/next/source-search-finds-short-forms.md.

## Decision-point inventory

None that allows or stops anything.

## 1. Over-block

Nothing is held.

## 2. Under-block

A shown message can still be the wrong one. Each carries the line that it is no proof. A department called IT is not searched by that name, as today; the other words of the question still are.

## 3. Level-of-abstraction fit

Simplest sound route: the one function that puts candidates and ranking together for a question of a person.

## Framework generality

No framework difference. The rewording comes from the model of whichever engine the agent has. An engine that offers no short form leaves the search as it was.

## 4. Signal and authority

The model keeps its say about the order. Who may see a message is decided before, by the same check as today. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The same model with the same questions ranks. It sees better candidates.

## 5. Interactions

The automatic check of quotes and the daily audit use another function and are not changed. The list of long words they share is not touched.

## 6. External surfaces

One sentence is added to a warning of GET /attribution/find, and up to six suggestions come instead of three when no model picked any. No new route, field or setting.

## 7. Multi-machine posture

Each computer picks its candidates with the same words. A computer with the older version still leaves short forms out until it is updated, and its answer stays valid.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

A message that names its subject only by a short form can be found by the long name. This is shown in tests with invented messages. Ten real searches follow the installation. None before the installation. After it, the question with the long name is asked ten times, one at a time. Counted is how often the message with the short form is among those shown; nine of ten is the goal.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer that repeats, no start and no repeat is added.

## Evidence pointers

tests/unit/attribution/findSources.test.ts, tests/integration/attribution-routes.test.ts. None before the installation. After it, the question with the long name is asked ten times, one at a time. Counted is how often the message with the short form is among those shown; nine of ten is the goal.

## Seen before

- **Searched:** how the words of a question are chosen, every user of that list, and the open changes that touch the same file.
- **Found:** the rewording model already offers the short form each time it was asked. The list of words then dropped it, and a word from a single rewording could fill the three places that are shown.
- **Differs:** the short form is kept as a word of its own. The list without a ranking keeps its first three and adds up to three more.

## Constitution check

One completed run on 1 January 2027 on this record, 113 standards, two possible points, answered here:

1. **Recall Is by Meaning, Not by Word-Match** (a message without a shared word, and short forms such as IT). The model rewords the question first, and the search looks for those words too. This change lets more of its suggestions count: the short forms were thrown away before. A message that shares no word with the question or its rewordings is still not found, as today, and the answer says that nothing found proves nothing. A short form that is also an ordinary word is not searched, as today: a trial with it filled the list with messages that only contained the word "it". The other words of the question still lead to the message.
2. **Judgment Within Floors** (six messages at most, three of them chosen as before). The list showed three; it now shows up to six. The first three stay so that no message that is shown today is lost. Six is a choice, not a measured limit: each message takes up to six hundred signs in the answer. The model still chooses from forty. A seventh message can be found with a name, a place, a day or a conversation, and the answer now says so.

## Second-pass review

**Reviewer:** Small Failures Big Delays, a session that did not write the change, on 1 January 2027.

**Verdict:** PASS on the code

1. The first version was sent back. It weighed each word by how many wordings use it, for the model's list too. A rare word that stood only in the question then lost its message: it was first before, and no longer among the forty the model gets. The same happened with "IT" in a question, which matched every ordinary "it".
2. The model now gets its forty without that weight, and ordinary words in capitals are left out. The list without a ranking begins with the first three chosen as before. In every case the reviewer tried, with messages 40 and 200 days old, the right one is shown and is first for the model.
3. Both cases are tests now. They pass without the change as well, because the search could do this before; they guard it.
4. The limits of time add up to the same fourteen seconds for the two model questions. A slow rewording leaves the ranking less time than before. The order is worked out twice, which costs little even with very many messages.
5. A second session compared the old and the new search with questions that were written before the change. None of the fixed set was lost, and more of the freely worded ones were found. Some of these questions had helped to choose the form, so fresh ones follow after the installation.
6. This is a reading. The test runs are listed apart.
