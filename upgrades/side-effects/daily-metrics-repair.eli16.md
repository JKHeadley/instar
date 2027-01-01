# Repair daily usage totals one day at a time after restart

The server can answer requests between daily checks after a restart. You do not need to do anything. If you open a report straight away, it may still show an earlier total until the check reaches that day.

The report for a day counts the tokens used that day. The individual entries expire one at a time. When some of the entries were gone, restarting the server could replace a good daily total with the smaller sum of what remained. In a test with invented entries, a total of 240 fell to 180, then 120, then 40 as the server restarted at different hours. With the usual settings, the server now keeps the stored total for that day. It cannot recover amounts already lost when the entries expired.

The check starts with today and works backwards. It also checks how the agent's decisions were graded. A grade given later still counts toward the day of the decision. Closing the database cancels the next step. The next start checks recent days again.

To undo the change, revert it.
