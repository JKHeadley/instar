# The server waits less for the disk, and an undo finds its plan

**Change class:** correction — corrects: observed: on 29 December 2026 a server with a large usage ledger stood still again and again, up to a few seconds each time, because it read the saved position of every usage record itself and waited for the disk; on 29 December 2026 the record of slow calls on a running server named the saving of its step counts among the calls that held it up several times on one day, up to about a second each time, because every single tool call of every session wrote the file at once; the instructions for undoing a change asked for section number seven of its report, while most reports of groups carry the plan under another number — surface: every answer of the server in that moment and every answer of the server in that moment and the instructions an agent follows when it undoes a change after a fault

These three small changes share no file and are tested together.

Once a minute the agent looks how far it has read its usage records. The server fetched that long list by itself, and when the disk was busy everything else had to wait. Now a helper beside the server fetches it, and the server goes on answering.

Your agent counts the steps its sessions take, to suggest a moment to look back on the work. Each step wrote that number to the disk while everything else waited. Now the number is kept in memory and written once a minute beside the server.

When a change does damage, your agent can take it back by a plan that was written before the change went out. It looked for that plan under a fixed number, and in newer reports the number is another one. Now it looks for the meaning of the heading and says which plan it took.

To undo all three, revert the change.

## The regular look at usage records no longer makes the server wait for the disk

Your agent keeps a ledger of how much its helpers have used. To add only what is new, it remembers for every record file how far it has already read. Once a minute it looks at all these positions and then opens only the files that have grown.

The list of positions is long, and the server used to fetch it by itself. When the disk was busy, everything else had to wait: a message, a page or a tap could take a few seconds longer for no visible reason.

Now a helper beside the server fetches the list. The server goes on answering and takes the finished list over, which needs only a small part of a second. The same files are read and the same usage is counted.

If the helper cannot answer, the server asks by itself as before. Nothing is deleted or moved, and there is nothing to set.

To undo the change, revert it.

## Counting tool calls no longer makes the server wait for the disk

Your agent counts how many steps its sessions take. After a certain number it suggests a moment to look back on the work and learn from it.

Until now each single step wrote that number to the disk, and the server waited until the disk was done. With several sessions at work this happened very often. When the disk was busy, a message, a page or a tap had to wait as well.

Now the number is kept in memory and written once a minute, beside the server. If the server is stopped normally, the last number is written before it ends. If a write does not succeed, it is tried again by itself.

Only if the program crashes can the steps of the last minute be missing from the count. Then the suggestion to look back comes a little later. A look back that has taken place is still written down at once.

To undo the change, revert it.

## The undo of a change finds its plan by what the heading means

Mia has a big box of building bricks. For everything she builds there is a sheet that also says how to take it apart again.

One day the bridge wobbles. Mia calls the robot: "Take the bridge apart, please!" The robot has learned: how to take things apart always stands at number seven. It takes the sheet, looks at number seven, and there it says: "The bridge is blue." The robot does not know what to do. The bridge goes on wobbling.

The sheets had changed. On some of them two things stand together, the bridge and the tower, and each has its own way of being taken apart, at number eight.

Now the robot no longer looks for a number. It looks for the words that say how to take something apart. If the bridge and the tower stand on one sheet, it takes the part about the bridge, because Mia said "the bridge". If Mia only says "something wobbles", it asks: "The bridge or the tower?"

And before it touches the first brick it says: "I am reading from the sheet about the bridge, under How to take it apart." If that is the wrong sheet, Mia can still call: "Stop!"

To undo the change, revert it.
