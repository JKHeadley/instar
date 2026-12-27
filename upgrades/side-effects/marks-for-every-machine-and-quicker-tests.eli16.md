# Machines without a tunnel address learn what is answered, and seven slow test files prepare once

**Change class:** correction — corrects: observed: on 27 December 2026 a machine was read live that had announced addresses and had no stored tunnel address, and three senders skip such a machine; seven slow test files prepared the same thing again for every case, 49 seconds together on 27 December 2026 — surface: the senders between the machines of one agent and seven slow test files

These two small changes share no file and are tested together.

If your agent lives on several machines, one without a public tunnel address now also learns which of your messages are already answered, and it gets the copy of the running conversation. Before, it was passed over without a word and could have answered a message a second time after taking over.

Seven of our test files prepared the same thing again for every single case, and one waited for fixed times. Each now prepares once and gives every case its own fresh copy. All cases are still there.

To undo both, revert the change.

## A machine without a tunnel address also learns which messages are answered

One agent can live on several machines. One of them talks with you; the others stand by and take over when it goes away.

For that to work without a repeated answer, the talking machine tells the others: this message is answered. It also sends them a copy of the running conversation.

Each machine can have several addresses. One is a public address through a tunnel, others work only at home or in a private network. The senders of these notes looked only at the tunnel address. A machine that had none was passed over without a word. The other parts of the system could reach it well, so nobody noticed.

If such a machine took over, it did not know which messages were answered. It could have answered one of them again.

Now these senders ask the same address finder as the rest. A machine that has a tunnel address is still reached by it, exactly as before. Only a machine without one gets another of its addresses.

One more place was put right on the way. When a machine hands over in good order, the other one answers "I am ready". That answer went to the first machine in the list. With three machines it could be the wrong one. Now it goes to the machine that asked.

To undo the change, revert it.

## Seven slow test files prepare their set-up once

Imagine a kitchen where the cook washes, peels and cuts the same vegetables again for every plate. The plates are fine, but the guests wait. Seven of our test files worked like that. One of them built a whole small repository again for each of its seventeen cases.

Now each file prepares once, and every case gets its own fresh copy, so no case can disturb another one. The voice test waited for fixed times, for example two seconds to be sure that a program was still running. Now the program runs until the test lets it go, so the test is quicker and certain at the same time.

All cases are still there, the same number in each file. For the three files where the checks themselves run differently now, we broke the program on purpose in five places. The cases that should notice it turned red.

Measured on the small Mac, the seven files take 35 seconds instead of 49. Three of them got clearly quicker. For the other four the gain is small, about as much as one run differs from the next.
