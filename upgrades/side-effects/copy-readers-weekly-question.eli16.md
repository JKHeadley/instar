# No copy goes where everybody can read it, and one update question a week

**Change class:** correction — corrects: observed: in a trial on 28 December 2026 with an invented copy the push by command line sent the folder of an agent to a new address without finding out who can read it, and the offer of the online copy did not name the conversations that go with it; and with automatic updates off the owner was asked again after every restart and every new version, although versions were being installed all the time — surface: the online copy of the folder of an agent, and the question about installing an update

These two small changes share no file and are tested together.

Before your agent sends the copy of its folder to an online address, it checks whether everybody can read that address. If so, it sends nothing and asks you to make it private first. If it cannot find out, it sends the copy as before and says so. The offer now says plainly that your conversations go along.

If you switched automatic updates off, your agent asked again and again whether to install the newest version, even while versions were being installed. It now asks at most once a week, and only if nothing has been installed for a week. With several machines only the leading one asks.

To undo both, revert the change.

## The online copy is not sent where everybody can read it

Your agent can keep a copy of its folder online, so that it survives a broken computer. The folder holds what the agent remembers and also your conversations with it.

There are two ways to set this up. If the agent offers it, it makes a private place for the copy and checks that it stays private. But there is also an older command, where you name the address yourself. That way sent the copy without asking who can read the address.

Now it asks before every single push. It knocks at the address like a stranger, without any key. If the address opens for a stranger, it is open for everybody. Then nothing is sent, and the agent tells you to make it private first.

Sometimes nobody can tell who can read an address. That can happen with a server of your own, or when a service cannot be reached. Then the copy goes on as before, so that nobody loses their second copy with an update. But the answer says plainly that it could not be verified, and asks to check who can read it.

Whatever happens, the copy on your computer stays saved.

The offer also says more clearly what goes along: your conversations and the files sent in them, not only memory and settings.

To undo the change, revert it.

## The question about installing an update comes at most once a week

A caretaker looks after the boiler of a house. The owner has said: “Do not change anything on it by yourself. Ask me.”

So the caretaker asked: “There is a newer part. Shall I fit it?” Then they went for lunch, came back, had forgotten that they had asked, and asked again. Meanwhile a fitter came every day and fitted the newest part. The caretaker saw the next part in the catalogue and asked once more. In a house with three caretakers each of them could ask.

Now the caretaker has a small book with two lines. In the first stands the day on which the part in the boiler was last changed, whoever changed it. In the second stands the day on which they last asked.

If either day is less than a week ago, they say nothing. The new part still stands in the catalogue for anyone who looks. If a week has passed on both lines, they ask once. And only the head caretaker asks.

When the fitter stops coming, the question comes back after a week. That is the point of it: it should come when nobody is taking care, and only then.

To undo the change, revert it.
