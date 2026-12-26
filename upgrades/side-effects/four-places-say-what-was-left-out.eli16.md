# An answer, two records and a page line say what was left out

**Change class:** correction — corrects: observed: on 26 December 2026 a work instruction that was marked as a report by mistake waited until its tries ended, and the sender was not told that a report never starts a conversation; on 25 and 26 December 2026 the server's freeze record had no line for 4 of 35 calls that held it for 1.2 seconds or more; on 26 December 2026, on release 1.3.2645, the line at the top of the Work page read "Needs you · ? Nothing found so far" while some places could not be checked; on 18 December 2026 three sign-in repairs stopped for a step only a person can do, and their records hold no reason — surface: the answer an agent gets when its message waits for a conversation that is not running and the freeze lines in the log and on the health page and the line at the top of the dashboard pages that says what needs the person and the event of a stopped sign-in repair, which names the kind of stop

These four small changes share no file and are tested together.

Agents can mark a message as a report, so that it wakes nobody. When a request for work was marked that way by mistake, it waited and nobody was told why. The answer now says it.

When your agent's server stands still for a second, it notes the moment so that the reason can be found. About one in ten was missing from the list; the cause is repaired.

The line that says what needs you said "Nothing found so far" when a place had not answered. Now it says that some checks are incomplete; open it to see which.

An agent repairs a lost sign-in by itself in a browser and stops at pages meant for people. Its entry said only that a person was needed. Now it names the kind of stop, in words from a short fixed list; text from a page never gets in.

To undo all four, revert the change.

## A message marked as a report says why it did not start a conversation

**Reviewer:** No Security Stalls, code pass by reading; unit 14/14, integration 33/33 and end-to-end 7/7 in the broader green receipt.

A message can be marked as a report when it is only giving information. Such a message does not ask an idle conversation to start. A message asking for work can start a conversation under the existing rules. Keeping those meanings separate prevents routine status reports from waking conversations that have nothing to do.

A work request was accidentally marked as a report. It waited and eventually ran out of delivery retries, but the sender was told only that no suitable session held the conversation. That left out the most useful fact: the report marker did not request a start. The sending helper has been corrected independently.

This repair adds that missing explanation to the response the sender already receives. It tells the sender that reports do not request a conversation start and that a work request should omit the report marker. It does not read the message to guess whether it contains work, start a new session for a report, change the number of retries, or bypass a stop or pause. It also makes no promise that removing the marker guarantees delivery: the original refusal stays visible.

A report to an already running valid session still arrives normally. A delivery notice stays quiet even if it carries a report marker. Tests cover those contrasts and a running session that started too late for a particular message. The change is a clearer explanation of existing behavior, not a new policy.

## The record of moments when the server stood still misses fewer of them

**1. Harm removed.** Sometimes the server stands still for a second or longer and answers nobody. It keeps a list of these moments so that we can find the reasons and remove them. The list had gaps: about one in ten was missing.

**2. Smallest change.** One line. The server looks at its measuring device a moment later than before.

**3. Left out.** No second measuring device, no other rhythm, no other limits.

## Why some were missing

A measuring device inside the server keeps the longest delay. Every five seconds the server reads it and sets it back to zero. After standing still, the server has several overdue jobs to do in one go: one of them is the reading, another is the device entering the delay it has just seen. If the reading came first, the device was set back to zero before it had entered anything, and the moment was gone.

## What already exists

The device, the list, the lines in the log and the health page.

## What is new

The reading waits until all overdue jobs of that round are done. Then the delay has been entered for certain.

## What could go wrong

The list will show slightly more moments than before. That is not a slower server but a better list. Two moments within the same five seconds still count as one, as before. The load report of the machine reads the same device and may say "busy" a little more often, when it really was. Readings cannot pile up, because each one follows directly after its round.

## What needs a decision

Nothing.

## The Needs-you line says that some checks are incomplete

At the top of the page stands one line that says how many things need you. The page asks several places for that number. Sometimes one of them does not answer.

If the others had nothing, the line said "Needs you · ? Nothing found so far". It was like a guard who says "nobody there" and does not mention that two doors were locked and could not be looked into.

Now the line says "Some checks are incomplete". Open it, and it names the places that did not answer, as before. You need not do anything about it: the page asks again by itself, and the line goes away when every place has answered and nothing needs you. A line with a number keeps its words. If every place answered and nothing needs you, there is still no line at all.

The fault was seen on the installed page on 26 December 2026.

To undo the change, revert it.

## A sign-in repair that stops writes down why it stopped

An agent keeps its accounts signed in. If one falls out, it tries to repair that by itself in a browser.

Some pages are meant for people only: a picture puzzle, a code on the phone, a question about permissions. There the agent stops and writes an entry. But the entry only said that a person was needed, not for what. When the account was signed in later by another way, the last trace of the cause was overwritten.

That is why nobody could say how often a picture puzzle had really been in the way.

Now the entry names the kind of stop. The words come from a short fixed list in the program. Text from a web page still never gets into the record. The agent stops at the same pages as before and asks no more and no less than before.

To undo the change, revert it.
