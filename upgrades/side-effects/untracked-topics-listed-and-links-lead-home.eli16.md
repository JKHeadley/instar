# The project list names untracked topics, a finished project links to its conversation, and a removed browser is told so

**Change class:** correction — corrects: observed: a read of the project list on 25 December 2026 showed that topics with an active project were missing; the daily note of 23 December 2026 listed five finished projects, each with a link to the dashboard, although each project has a conversation in Telegram; on 25 December 2026 the page of a removed browser stayed on "Conversations could not be loaded" and never said that the browser was removed — surface: the project list on the Work page and in the phone app and the daily note of the Chief of Staff and dashboard/console/browser-device.js

These three small changes share no file and are tested together.

The page with your projects showed only those that a helper checks regularly. Other topics with an active project were missing, and the page still said it was complete. Now each of them has a row under the name of its topic. The row says that the project is recorded as active and that nobody checks its progress.

Once a day your agent lists projects that look finished and asks you to confirm them. Under each stood a link that took you out of Telegram to the dashboard, although you talk about the project in Telegram. Now the link opens that conversation. Projects from the app or from Slack keep the old link.

A browser that you removed could show an error and a button for trying again, although trying again could never help. The page now notices that its key is gone, asks the agent why, and says that this browser was removed. The card for setting it up again stands in the same place.

To undo all three, revert the change.

## The project list shows topics whose active project nobody tracks

An agent works on many things at once. Each has its own conversation in Telegram, with a name and a small picture. There is also a page called Work, with a list of the projects.

The two did not fit together. The page listed only projects that a kind of supervisor, the Chief of Staff, looks after. Many projects were written down as active and had their own conversation, but nobody had asked the supervisor to look after them. They were simply missing, and the page did not say so.

Now the page looks into both books. A project that stands only in the second one gets a line too, under the same name as its conversation. The line is honest about what it does not know: it says that the project is recorded as active and that nobody checks its progress. It does not claim that it is moving, and not that it is stuck. It has no buttons, because pausing or finishing works only for projects that are looked after.

If the second book cannot be read, the page says that it could not check everything. Before this, an empty place looked like "there is nothing".

Reading the list starts nothing. No supervisor is put on a project because somebody looked at the page. People other than the owner still see no names here.

To undo the change, revert it.

## The link under a finished project opens its conversation

Once a day your agent can send you a short note. If a project looks finished, the note asks you to confirm it. You tap Done, or you look at the project first.

Under each project there was a link. It opened the dashboard, a page in the browser. But the conversation about the project is in Telegram, the app in which you are reading the note. On 23 December 2026 one note sent its reader to the dashboard five times.

Now the link opens the conversation itself, if the project has one in Telegram. The word in front of it fits: "Conversation". Projects that live in the Instar app or in Slack keep the page on the dashboard, called "Details" as before.

The link always leads somewhere. A small private chat has no addresses for its topics in Telegram; there the page on the dashboard stays. If there is neither, the note has no link, as before.

The link opens the conversation of the project. A link of its own for each point to be judged does not exist today, because no such link is stored anywhere.

To undo the change, revert it.

## A removed browser is told that it was removed

You can let a browser read and write your conversations. It then holds its own key. When you remove that browser, its key must go, and the page should say: "This browser was removed." Below that stands a card to set it up again.

Most of the time this worked. Sometimes it did not, and the reason was a small race inside the page.

Two parts of the page look at the key. One reads the list of conversations. The other looks after messages that were saved but not sent yet. Both ask the agent whether the browser is still allowed.

If the list came first, everything was fine: the agent refused the call, the page asked why, and it showed the card.

If the other part came first, it deleted the key quietly. A moment later the list wanted to send its call and found no key. The page took that for a broken connection. It said "Conversations could not be loaded. Try again." The person could press "Try again" as often as they liked. It could never work, and nothing said why.

Now a missing key counts as a refusal, not as a broken connection. The page asks the agent why, hears that the browser was removed, and shows the same card in both cases.

Nothing else changes. No new words, no new rights, and a removed browser still sees no conversations.

We found this because one test failed once. It looked like a slow computer, but it was a real mistake in the page.
