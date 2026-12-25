# The server spends less time on two frequent questions

**Change class:** correction — corrects: observed: before each delivered message the server asked the terminal program twice in a row, and the second answer contained the first; on 25 December 2026 this question alone was among the five largest entries in the list of calls that hold the server, over one hour; seven stops of the server of 1.0 to 2.7 seconds on 25 December 2026, each with GET /metrics/features as the longest piece of work; two of its four queries read all kept records to answer for a short time — surface: the time the server has to answer while sessions send each other messages and the time the server has to answer while the Costs page is open

These two small changes share no file and are tested together.

Before your agent hands a message from one session to another, it asked two things: is that session alive, and which program runs there? The second answer already tells the first. It now asks for the program first. If that is one of the agent programs it knows, the message is delivered. For any other answer it still asks the full question, so nothing is typed into a session that is over.

The Costs page shows figures about the small checks your agent makes in the background, and refreshes them while it is open. Two of the four questions behind that read all kept records every time and held the agent up. They now read only the chosen time. The figures stay the same; the wait is shorter, not gone.

To undo both, revert the change.

## Delivering a message to a session takes one question less

Imagine a postman who brings a letter to an office. Before he puts it on the desk he wants to be sure of two things. Is anybody in? And is the person at the desk the right one to take letters?

Until now he knocked and asked: "Is anybody in?" Somebody answered: "Yes." He closed the door, knocked again and asked: "Who is at the desk?" The answer was: "Anna, she takes the letters." With that second answer he already knew that somebody was in. The first question was wasted.

The postman is our server, the letter is a message from one session to another, and the office is the terminal window of a session. Each knock is short, but while he waits at the door he can do nothing else, and he delivers letters all day long.

Now he asks first: "Who is at the desk?" If the answer is the name of one of the agent programs we know, he puts the letter down. If the answer is anything else, for example only an empty desk with the light on, he asks the second question as before and decides as before.

One thing we had to look at closely. A window can stay open after its program has ended, and it may still show the old name on the door. So the question is asked in a way that such a window answers "unknown". Then the second question comes, exactly as today, and nothing is typed into a session that has ended.

If something is wrong with the change, we take it back in one step. Nothing is stored.

## The figures of the background checks are read by time

Your agent writes down each small check it makes in the background: how long it took, and whether something went wrong. The Costs page shows a summary of that, for a day, a week or a month, and it asks again every thirty seconds while it is open.

To answer, the server asks its database four questions. Two of them went through every record it still has, even if the page wanted only the last day. That is like leafing through the whole diary to find what happened yesterday. While the server leafs, it answers nobody.

The database has a register by date. It did not use it here, because the questions also ask for the records sorted by check, and it held the register by check for the better one. Now the two questions are put in such a way that it opens the diary at the right date and sorts only what it finds there.

The answer is the same. The other two questions stay as they are, because for one of them the same step made long windows slower. So the wait becomes shorter, it does not go away.

To undo the change, revert it.
