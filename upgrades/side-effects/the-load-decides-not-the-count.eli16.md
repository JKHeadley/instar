# A full session count no longer stops work while the computer has room

Your agent starts sessions for its work. So that it does not overload your computer, there is a limit on how many may run at once.

This limit was a plain number. When it was reached, every further automatic start was refused, whether the computer was busy or idle. The agent also measures how busy the computer really is. But that measurement was asked only after the number had said yes.

The owner of this agent asked that the real load decides, not a number. Now it does at the limit. If the last measurement is less than a minute old and good, and there is enough free memory, one more session may start. If there is no measurement, or an old one, or an error, the start is refused as before. A number that is reached is still a good reason to stop when nothing better is known.

There is still an upper end: never more than three times the number, whatever the measurement says. If several sessions start at the same moment, each of them is counted, so they cannot slip through together.

Below the limit nothing changes. The one extra start for a scheduled job stays as it was. Sessions that you start yourself are not touched. No setting changes.

To undo the change, revert it.
