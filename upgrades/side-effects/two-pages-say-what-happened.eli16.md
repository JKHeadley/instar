# Two pages say what really happened

**Change class:** correction — corrects: observed: on 25 December 2026, in a preview of the shipped page with a refused or missing clipboard, Copy on an unconfirmed message changed nothing on the page, so a later paste could insert older, unrelated text; on 25 December 2026 the Repositories page said "Copied to" for 19 repositories that held commits which had never been pushed — surface: the Copy button of a draft on the Sessions page and the line of each repository and the headline of the Repositories page

These two small changes share no file and are tested together.

On the Sessions page, a message that could not be confirmed as sent stays on screen with a Copy button. If your browser did not allow copying, that button did nothing and said nothing, so you could paste something old by mistake. It now says "Copied." only when the text is really on your clipboard. Otherwise it selects the text and tells you to copy it by hand.

The Repositories page said "Copied to" as soon as a remote was set up, even if work had never been pushed there. You could believe that work was safe when it existed on one machine only. The page now names the remote and says beside it what is not pushed. The headline no longer promises that everything has a copy.

To undo both, revert the change.

## Copy on an unsent message says whether it worked

When you type a message to a session in the dashboard and the machine cannot confirm that it arrived, the page keeps your text above the message box. You can send it again, copy it or discard it.

The Copy button had a gap. A browser may refuse to copy, and on a plain http address it offers no copying at all. In both cases the page said nothing. You would think the text was copied, paste somewhere else, and get whatever you had copied before. It is like a photocopier that stays silent when it is out of paper: you walk away with the sheet that was already in the tray.

Now the page waits for the browser to answer. If the text is on the clipboard, it says "Copied." If not, it marks the text for you and says that copying is blocked and that you need to copy it by hand. Your message stays where it is in every case, and the sentence stays when the page refreshes the drafts.

Nothing else changes. When a message counts as sent, when it is kept and what Send again does are all as before. Nobody has reported this fault; it was found by reading the page and reproduced in a preview.

To undo the change, revert it.

## The Repositories page no longer calls a set-up remote a copy

Instar lists every repository it works in, so that you can see whether work exists on one machine only. If that machine is lost, such work is lost with it.

The list said "Copied to" as soon as a remote was set up. A remote is only an address. It is like writing the address on a parcel: that does not mean the parcel was sent. On 25 December, 19 repositories were shown as copied while they held commits that had never left their machine. The same line did add how many branches were only there, so it contradicted itself.

Now the line says "Remote:" with the address, and beside it what is not pushed. If nothing unpushed was seen, it says exactly that. "Seen" is meant literally: the check does not contact the remote, it reads what git knew when it last fetched or pushed. If the unpushed work was not read, the line says so.

The headline had the same fault. It said that every repository has a copy somewhere else whenever nothing was overdue, even above a repository without any remote. It now says "No overdue unpushed work found".

What is checked, what counts as a problem and the cards at the top of the page stay as they are.

To undo the change, revert it.
