# A phone on another machine is removed only when that machine confirms, Devices shows phones and browsers apart, and one silent machine no longer hides second copies of files

**Change class:** correction — corrects: observed: on 26 December 2026, read in the code and tried with made-up machines, a removal passed to another machine was reported as done without the confirmation of the machine that holds the phone; the Devices rename combined browser and phone entries and labeled browsers as computers; a notice open since 25 November 2026 said it could not tell whether app files have a second copy, although another machine held every file — surface: the answer to a removal and the Devices tab and the Devices tab and the pairing page and the notice about second copies

These three small changes are tested together. Two of them touch the same page, in different places.

If your agent runs on several computers, each phone is held by one of them. When you removed a phone from another computer, the page could say "Removed." although the computer that holds the phone had not confirmed it. Now it says so only when that computer confirms it and its list agrees. Otherwise the page tells you what is still missing. If the owner has to agree first, the row says "Not removed yet. The owner was asked." and offers Check again.

The browser you once used to read a document looked like another computer in the list. Now the list has a heading for Phones, one for Browsers and one for Computers, and you only see a heading when there is something under it.

Your agent copies the photos and documents of your conversations between its computers. One notice said it could not tell whether they have a second copy, and it could never close while one computer sent no list. Now one other computer that lists a file is enough. If a file is in no list and a computer is silent, the notice still says that it is unknown, and for how many files.

To undo all three, revert the change.

## A phone on another machine counts as removed only when that machine confirms it

An agent can run on several computers. Each phone is held by one of them, the one it was paired with. If you remove a phone while you are looking at another computer, that one passes your wish on.

Until now the removal could be reported as done although the computer that holds the phone had not confirmed it. Now it counts only when that computer says that it removed the phone, and when its own list shows the phone as removed.

If nobody confirms it, the page says so and you can press Remove again. If the owner has to say yes first, the row says "Not removed yet. The owner was asked." Its button is then called Check again. It only reads the list and asks nobody a second time. If the phone is still in the list afterwards, Remove is back. That alone does not say what the owner decided: the question may still be open.

The question before the removal no longer promises that the phone stops "at once". Nothing changes for an agent that runs on one computer, except that the page also looks at the list once before it says "Removed."

To undo the change, revert it.

## Phones, browsers and computers stand apart

The page is still called Devices. When you open the list, you can find the phone app under Phones and the browser you used to open a document under Browsers. A desktop app appears under Computers. If you use both the app and a browser on one computer, they can each have their own entry. Look for the name of the one you mean before you tap Remove.

The list on the pairing page works the same way. You only see a heading if there is something to show under it. If an older agent cannot tell what kind of device it is, you can still find it under Other devices. A device waiting for confirmation still says so. You can still see when a browser was last used if that information is available.

You do not need to pair anything again. Opening the list will not change your devices or their access. Removing a device still takes a separate confirmation.

## One silent machine no longer hides that files have a second copy

Photos and documents from app conversations are stored by the agent. If the agent runs on several computers, each file is copied to the others, so that a broken disk loses nothing.

Once an hour every computer asks the others which files they hold. From the answers it knows which of its files have a second copy. If a file has none for a long time, the owner gets a notice.

One notice was wrong. It said: "Cannot tell whether app files have a second copy". It had been open since 25 November and was reported again and again, last on 26 December. In truth every file had its second copy.

The reason was a rule that was too strict. As soon as one single computer sent no list, the agent gave up counting altogether, even if another computer had just confirmed every file. And one of the computers never sends a list, because it does not use the app connection. So the notice could never close.

Now one confirmation is enough. If any other computer has reported a file within the last two hours, that file has a second copy, whoever else is silent.

The agent stays careful where it really does not know. If a file is in nobody's list and one computer has not answered, the answer is still "unknown", because the silent computer might hold it. If nobody has answered at all, it is "unknown" too. The notice then also says how many files are unclear, instead of sounding as if all of them were.

The rule for a real danger is unchanged: a file that exists on one computer only is still reported.
