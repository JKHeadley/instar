# A retired mentor setting stops coming back

Each agent keeps its settings in one file. When the agent updates, two steps touch that file. First, a "defaults pass" adds any setting the file is missing, using a built-in list of default values; it never changes a value that is already there. Second, a list of one-time clean-up steps runs, each marked as done in the file so it never runs twice.

One of those clean-up steps removes an old mentor setting, a daily dollar spending cap for the mentor feature. That cap was never read by any code, so it did nothing, and the clean-up was meant to remove it for good. But the built-in default list still contained the cap at 50 cents. So the next update's defaults pass put it straight back, and because the clean-up was already marked as done, it never removed it again. Every agent that has updated twice carries the dead setting today, and anyone reading the file sees a cap that is not enforced.

Now the cap is gone from the default list, so nothing adds it back. The clean-up step gets a new done-mark, so it runs once more on existing agents and removes the copy the defaults pass had restored. All other mentor defaults (on or off, how often it runs, how many rounds per day) are unchanged and still added.
