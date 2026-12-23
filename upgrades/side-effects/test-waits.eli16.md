# Tests that measured the computer instead of the product

Some of our tests failed now and then on a very busy computer and passed when they ran again. Nothing in the product was shown to be wrong. The tests were measuring how busy the computer was.

There were four causes. Three tests gave a helper program only a few seconds to answer. One test let a check use its short time budget, although it wanted to see the decision and not the speed. Two tests looked just once for something that arrives a little later. And one test started 300 extra programs only to turn a small letter into a capital one.

Now the helper programs get more time when the computer is busy. The decision test uses a copy with a larger budget. The two tests keep looking until the thing they wait for has happened. The last test writes the capital letter directly.

If something really gets stuck, all of these tests still fail. For one of the causes we have direct proof; for the others it is the likely explanation. Nothing in the product changes.
