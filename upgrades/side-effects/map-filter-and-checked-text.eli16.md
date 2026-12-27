# The feature map obeys its filter, and the message check knows which text was checked

**Change class:** correction — corrects: observed: on 27 December 2026 the Maturation page in Chrome, 390 wide, showed the switch for features without a planned fix below the feature map and outside the first screen, and the map kept every square after a tap on it; on 27 December 2026 a request for an approval was held three times although its constitution check had run — surface: the order of the parts and the map on the Maturation page and the message check and the card check, when a request asks to approve a design

These two small changes share no file and are tested together.

On the Maturation page the search box, the switch "Only no fix planned" and the sort choice now stand above the coloured map, and the map shows only the features that match.

Before an agent asks its owner to approve a design, a check compares the design with the basic rules. A second check reads the request and now knows for certain which text was checked.

To undo both, revert the change.

## The filter stands above the feature map, and the map follows it

The Maturation page tells you how the features of your agent are doing. It starts with one sentence, for example that most features work and a few need attention.

Often the next question is which of them nobody is taking care of. There is a switch for exactly that. Until now it stood below a map with one coloured square for each feature and a paragraph that explains the colours. On a phone you had to scroll past all of that to find it.

Now the switch, the search box and the sort choice stand directly above the map. You read the sentence, you tap the switch, and at once the map and the list show only the features without a planned fix.

That is the second part of the change: before, the map kept all its squares after the tap, so it looked as if nothing had happened. The colour buttons below the map still name the numbers of all features, so that you can go to every group.

To undo the change, revert it.

## The message check knows which text the constitution check read

Before an agent asks its owner to approve a design, it has to run a check: does the design fit the constitution, the list of basic rules? The request then says in one line what the check found. A second check reads every outgoing message and holds a request that carries no such line, or one that is not true.

To know what is true, the second check gets a list of the checks that were run. Each entry carries a short sum, a kind of fingerprint of the checked text. But nothing compared the fingerprints. The model that reads the message only saw a few letters and had to guess. On 27 December it guessed wrong and held a request whose check had run. The file had a line break at its end, the message did not, and so the fingerprints differed.

Now the program compares, and it tells the model in plain words: this check read exactly the text under review. White space at the end no longer counts.

There was a second trap. Most messages have no heading, so their checks were all filed under "untitled" and pushed each other out. Now the first line serves as the name. That matters, because the usual order is: check the text, add the line with the result, send. The sent text is then a little different from the checked one, and the name shows that they belong together.

The third change is about several runs. The check gives slightly different answers each time. Until now a request had to report every run. Now the newest run counts, and the request must name what it found. An earlier, cleaner run cannot be shown instead. One thing becomes possible: somebody may run the check again until it comes out clean and report that run. The model still sees all counts.

To undo the change, revert it.
