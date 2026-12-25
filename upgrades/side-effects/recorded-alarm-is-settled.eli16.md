# A recorded job alarm is settled, an unused health record is gone, and one page is corrected

**Change class:** correction — corrects: observed: between 2026-12-16 and 2026-12-24 the health check's alarms were sent 658 times and never counted as delivered, although the server had recorded them — surface: the attention list no longer says that such an alarm could not be delivered

These three small changes share no file and are tested together.

Some scheduled jobs report when something looks wrong, for example when the disk is getting full. By default such reports stay quiet: the server writes them down and answers "recorded". The part that sends the alarms did not know that answer and took it for a failure. It tried again after a few minutes and then once an hour, 658 times in eight days, and after the sixth try it put a notice on the attention list saying that the alarm could not be delivered. That was not true. Now "recorded" counts as done. A critical alarm that was kept quiet gets the same quiet entry on the list that a lesser one already had, and the entry goes away when the problem is gone. Nothing becomes louder.

The second change removes a small record from August that should say how well each Codex account is doing. It was never connected: nothing wrote into it and nothing read it. The real numbers are counted elsewhere, and the page that described the old record now describes those.

The third change corrects a page. It described a protection that sends a private answer to a direct conversation when several people read along in a group. That part was written but never connected. The page now says so first, and advises to ask private things in a direct conversation. The part itself stays, because its owner wants to connect it later.

## A job alarm that was kept quiet is settled

Some scheduled jobs report when something looks wrong, for example when the disk is getting full. By default such reports stay quiet unless the owner asks to see them. So the server does not send them as a message. It records them and answers "recorded".

The part that sends the alarms did not know that answer. It only knew "sent" and "failed", and took "recorded" for a failure. It tried again after a few minutes, then once an hour, for as long as the problem lasted. In eight days that made 658 attempts. After the sixth attempt it also put a notice on the attention list saying the alarm could not be delivered. That was not true.

Now "recorded" counts as done. The alarm is not sent again, and the false notice does not appear. If such a notice is already there because earlier attempts really failed, it is closed.

One gap would have remained. A lesser alarm always gets a quiet entry on the attention list, but a critical one did not, because it was expected to arrive as a message. If a critical alarm is kept quiet, it now gets the same quiet entry. The entry disappears when the problem is gone.

Nothing becomes louder. Alarms that piled up before this change are not sent afterwards.

## The unused health record per Codex account is gone

In August a small record was written that should say how well each Codex account is doing: how fast it answers and how often it fails. A second part was to move work away from a slow account with these numbers. The record was never connected: nothing ever wrote into it and nothing ever read it.

How can one be sure that nothing needs it? Two different searches were made. The first followed every connection between files, starting from the places where the program really begins. This file is not reached from any of them. The second searched for its name everywhere: in the program, in the scripts and in the documents. Only its own test and one page of the documentation name it.

The question behind it is answered elsewhere today. For its own small Codex calls the program counts, for each account and each hour, how many ran, how many failed and how long they took on average.

The page told readers that the unused record does this work. It now describes the real numbers. It also says plainly that the part that would move work away from a slow account gets no readings today and never acts.

## The page about private answers says that this protection is not active yet

An agent can take part in a group where several people read along. If one of them asks something private there, the answer appears for everybody. In spring somebody wrote a part for this: it looks at an answer, and when it seems private, it should send it to the person directly.

That part was written and tested, but it was never connected. Nothing in the running program uses it. The page in the documentation, however, described it as if it worked. It even said that it makes shared groups safe, and it named a setting that does not exist.

That is not a small mistake in a text. Somebody who trusts the page could ask about money or health in a group and expect a private answer.

The page now begins with the truth: this protection is not active yet, and a reply goes to the place where the question was asked. It gives the simple advice to ask private things in a direct conversation. Below that it says what the part is meant to do one day. The part itself stays, because its owner wants to connect it later.

Nothing in the program changes.
