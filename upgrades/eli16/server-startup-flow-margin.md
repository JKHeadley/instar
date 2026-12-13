# The server's startup function was one change away from being too big to check

The program that checks our code for type mistakes gives up on a function when it has to follow too many "if this, then that" branches in a row to work out what a value can be. The server's startup function is about 35,000 lines long. Near its end, the checker had to follow 1,995 branches in a row, and its limit is 2,000. So the next change that added a few branches anywhere in that function would be refused, and on 12 December two cars together were refused for exactly that reason.

The function already has a way around this. A block of code wrapped as its own small async function is checked on its own, so its branches no longer count toward the long chain. Forty-eight blocks were already wrapped this way. This change wraps twelve more existing blocks, chosen because they have many branches and nothing inside them is needed later by the code around them. The code inside each block is unchanged; each block gains two lines of comment, one opening line and one closing line.

After the change, the longest chain is 1,673 branches, so there is room for many more changes before the limit is reached again. To keep it that way, new server wiring should go into its own file, with one line in the startup function that calls it.

Nothing the server does changes. Each block still runs at the same point in startup, in the same order, and any error it raises still goes where it went before.
