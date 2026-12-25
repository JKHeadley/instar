# Do not ask everybody for their key when no key is missing

Imagine a caretaker with a box of keys. Sometimes a key stops working. Then he must find everybody who uses that key and warn them before they stand in front of a locked door.

So far he did it like this. Every thirty seconds he went to all twenty-four people in the house and asked: "Which key do you have?" Then he went back to his box, looked whether any key was broken, and compared. Nearly always no key was broken, so he threw all twenty-four answers away. Half a minute later he started again.

Now he looks into the box first. That costs nothing, because the box stands beside him. If all keys work, he is finished. If one is broken, he goes round and asks everybody, exactly as before.

Our program is the caretaker. The keys are the logins to our accounts, and the people are open conversations. While he goes round, he serves nobody else. On one evening we counted 322 such questions in five minutes, although not a single login was missing.

A second caretaker did the same thing every three minutes, for another reason. He now looks into the box first as well.

What stays the same? We still ask each person for the key really in their hand. We do not trust the list on the wall, because that list was wrong once, and somebody ended up in front of a locked door.

There is one honest detail in the notebook. When nobody was asked, he now writes "not asked" and not "zero people". Otherwise somebody could think later that the house was empty.

If this turns out to be wrong, we go back to the old order in one step.
