# The First Test Machine Takes Changes First That Leave the Second One Alone

We test every change to our program on a fast computer before it goes in. A second, slower computer can help. It takes one change and needs almost half an hour. In that time the fast computer finishes three or four others, and each of them goes into the program.

The result of the slow computer only counts if none of those others touched the same files or files that everything depends on. The program looked at the next two in line to be sure. But four went in, and the fourth was one of the clashing kind. So the slow computer had worked half an hour for nothing.

Now the program does not guess how many will go in. While the slow computer works, the fast one takes changes first that do not clash, and leaves a clashing one for a little later. If only clashing ones are left, it takes one of them, because the fast computer must never stand still.

Nobody waits long. A change is left for later during one run of the slow computer at most, not during the next one as well. A change that somebody put in front on purpose is never left for later, and while such a change would clash, the slow computer does not start at all. If the main program is broken and needs a repair, the order is not touched. Every change that is left for later is named in the log.
