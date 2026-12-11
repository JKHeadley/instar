# A button to let a test machine's repair keep going: the plain version

**What this is.** Your machines take turns running tests. When one of them falls behind the lead machine's version, it is repaired automatically. If a machine falls behind too many times in one day, the system stops repairing it, so a broken install cannot loop forever. Repair then waits until a person says "I've seen this, carry on." Until now, saying that took a typed command, and no one should be asked to type commands.

**What already exists.** The safety stop, and the acknowledgement it waits for, which is protected by your dashboard PIN and lasts one day. Both already worked. Only the button was missing.

**What is new.** At the top of the Machines page, a card names the machine, says in plain words what is stopped or about to stop and since when, and gives one button, "Restart repair" or "Keep repair running". A line above the button says what the tap does. The page headline turns amber and says the machine needs one tap. The same item appears in Needs You, and the warning message that used to show a command now points to this page.

**When it shows.** The card shows when repair is stopped now. It also shows when the very next slip would stop it, using the same count the safety stop itself uses. It goes away once an acknowledgement is in force. If the page cannot read the state, it says "can't tell", never "all fine".

**The safeguards.** The button needs your PIN, exactly like the dashboard's other protected buttons. Nothing about how the acknowledgement works was changed. The new information the page reads holds no secrets: the window length, the stop count, how long an acknowledgement lasts, and who acknowledged and until when.

**What to decide.** Nothing. One person checked the code once, and someone who had not seen the code confirmed from a phone-size picture what the page asks for. It can be undone with one revert.
