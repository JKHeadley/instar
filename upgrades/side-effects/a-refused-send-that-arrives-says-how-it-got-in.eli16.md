# A test that tells us how a message got through a closed door

One agent can send a message to another in two ways: directly on the same machine, or over a relay. One of our tests checks what happens when the direct way is refused. It starts a small receiver, closes its door in the middle of the sending, and expects the message to go over the relay.

On a rented Linux machine the message arrived directly although the door was closed. It happened once. The program told the truth about it: the message really had arrived. So something in the test, or in the way that machine handles connections, let it in. We do not know which.

We tried the bare sequence 24,000 times on two of our machines, and it was refused every time. Guessing does not help here. Repairing the wrong thing would cost a rented machine to find out.

So this change repairs nothing. It lets the receiver keep a short list: which port it uses, each connection that comes in, each request, and the moment its door closed. If the test is red again, it prints that list. We can then see which connection carried the message and whether it came before or after the closing.

What the test checks is the same as before, and nothing in the product changes.
