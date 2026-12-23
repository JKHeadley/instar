# Two tests that measured the computer instead of the product

Two of our tests failed now and then on a very busy computer and passed when they ran again. Nothing in the product was shown to be wrong. The tests were measuring how busy the computer was.

The first test starts a small helper program, ends it early, and looks whether the program still deleted a private file on its way out. It gave the program a fifth of a second to get ready. On a busy computer that was too short, so the program was ended before it had learned to clean up. Now the test waits for a file that the program writes only when it is ready.

The other test watches a rescue program. It wants to see why the rescue started, and it also compared clock times. The rescue started for the right reason and in time, but finished its work a moment late. One comparison is gone, because the reason already proves the point. The other one now allows a minute. The mistake it looks for would be a whole hour, so it is still found.

If something really gets stuck, these tests still fail. The causes come from reading the code; the failures were not reproduced on purpose. Nothing in the product changes.
