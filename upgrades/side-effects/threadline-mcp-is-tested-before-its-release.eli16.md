# The Small Messaging Package Is Tried Against Instar Before It Goes Out

threadline-mcp is a small program of its own. With it another assistant can exchange messages with an Instar agent. We publish it separately, and it has its own tests.

Five more test files do something more valuable: they start the finished little program, start a real Instar agent beside it, and let the two talk. To do that they need the parts the little program is built from. Our test computers do not have those parts. So the five files looked around, saw that something was missing, and politely stepped aside. In every single run. A test that always steps aside looks exactly like a test that has nothing to complain about.

Meanwhile Instar learned to encrypt its replies to a paired partner. That is an improvement. But one of the ten cases still expected the old, unencrypted reply with its warning, and nobody noticed that it no longer fitted.

Now the ten cases run at the right moment: right before the little program is published. If one fails, or steps aside, nothing goes out. The case with the reply now looks at both kinds: an older Instar without encryption, where the warning must appear, and today's Instar, where it must not.

If you only use Instar, you will notice nothing.
