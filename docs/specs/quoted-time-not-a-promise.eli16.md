# A time in quotation marks is not a promise: the plain version

**What this is.** Your agent watches its own messages for promises such as "I'll send the next update by 6:30". If that time passes without a follow-up, it reminds itself, and the reminder shows in the conversation. The same reading of times also decides when a message between two sessions becomes an order with a deadline.

**What went wrong.** On 11 Dec the agent posted a correction that quoted an example: the change that keeps "I will send it by 05:00" reports off the orders list is on hold. The watcher read the quoted 05:00 as a promise, and at 05:18 it told the reader that an update was late. Nothing was late. A wrong message reached a person.

**What is new.** Before reading a time, both checks now blank out anything inside double quotation marks, straight or curly. A quoted example is treated as an example, not a promise.

**The safeguards.** Nothing else changes. Times outside quotation marks are read exactly as before, so real promises and real orders are still caught, and a quoted example does not hide a real promise later in the same sentence. Single quotes are left alone, because apostrophes would confuse them. A quotation mark that is never closed blanks nothing, which errs toward catching the promise.

**What to decide.** Nothing. It is one small change in one file, reviewed once by someone other than its author, and one revert undoes it.
