# Path checks fold separators in one more place

Mia and Ben both keep an address book. Mia writes "Garden Street / 5". Ben writes "Garden Street \\ 5". They mean the same house.

At the door stands a helper with a list. The list is written the way Mia writes. When Ben hands in his slip, the helper compares the signs one by one, finds a different stroke, and says: "That is not on my list." But it is the same house!

A computer with Windows writes its paths the way Ben does. A Mac writes them the way Mia does. One check in Instar was like that helper.

Now the helper first turns every stroke the same way, and only then looks at the list. So the same house is recognised, no matter who wrote the slip. On a Mac nothing is different, because there the strokes already matched. The helper still reads the whole address, letter by letter, exactly as before.

To undo the change, revert it.
