# The command guard asks once instead of thirty times

Before your agent runs a command on the computer, a guard looks at it. The guard knows a list of dangerous things, such as wiping a whole disk. If a command does one of them, the guard says no.

Until now the guard was very thorough in a slow way. It took the first dangerous thing from its list and searched the whole command for it. Then it took the second one and searched again, and so on, thirty times. It did that even for a harmless command.

Now it first asks one question: is anything from my list in here at all? If the clear answer is no, it is done with that list. If the answer is yes, or if the question went wrong in any way, it goes through the list one by one, as before.

So the guard is just as strict as it was. It says no to the same commands, with the same words. It only needs less of the computer's time, and it runs before every single command.

To undo the change, revert it.
