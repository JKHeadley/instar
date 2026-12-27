# One lucky retry opens no notice, and a cut-off correction check is made later

**Change class:** correction — corrects: observed: in December 2026 every test file that passed on its second try opened a notice of its own, and these notices stayed open because nobody works on a single one; a count over the month up to 27 December 2026 found messages of the owner that the check for corrections never read, because it gave up on time or the server stopped — surface: the notices of the local test line and the check that looks for corrections in what the owner writes

These two small changes share no file and are tested together.

When a test fails once and passes on its second try, your agent now only counts it. If the same file needs a second try three times within seven days, you still get one notice.

Your agent looks in your messages for corrections. If that check was cut off, the message is now read later, after the next start or after your next message, within two days.

To undo both, revert the change.

## A test that passes on its second try once no longer opens a notice of its own

Before a change is merged, a machine runs all the tests. Now and then a test fails for no good reason, for example because the machine was busy. Then the file gets a second try alone. If it passes, the change goes on.

Until now each file that passed this way opened a notice, the very first time. The idea was that someone would then repair the test. In practice nobody works on a test that stumbled once. The notices stayed open, and among them the few that matter were hard to see.

Now one stumble is only counted. You can still see the count and the date for each file. When the same file needs its second try three times within seven days, a notice is raised with the number, at most once in seven days. That is a sign of a real weakness, and it is worth somebody's time.

Nothing changes in how a test is judged. A test that fails twice still stops the change.

To undo the change, revert it.

## A message whose correction check was cut off is read later

When you write "please do not do that again", your agent should learn from it. For that, each of your messages gets a quick check: is there a correction in it?

The check has only a short time. Sometimes the answer came too late, and sometimes the server was started again in the middle. Then the message was dropped. Nobody looked at it again, and a correction in it was lost.

Now the check looks back. After a start, and after each new message it has read, it searches the last two days for your messages that it never finished. It takes up to five of them, the oldest first, and asks the same question as always. It also takes the answer that stood before the message at that time, not the newest one, so that it is understood rightly.

It reads only what you wrote yourself. Forwarded texts and messages of other people are left out, and if the store cannot show who wrote a message, it is not read. After three failed tries it stops, and the limit for each day stays as it was.

To undo the change, revert it.
