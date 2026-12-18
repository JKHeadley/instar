# 🔐 Let One Worker Join the Test Line

The new worker has its own sign-in for the service that accepts tests. The computer assigning tests uses a different sign-in, so the worker turns down its requests. Repeating setup would give the worker another random sign-in. Sending every saved account to every computer would also change things that already work.

This change lets the lead computer send just the service sign-in to one computer already enrolled under the same owner. The administrator lists each permitted sign-in together with the exact computer allowed to receive it. The list starts empty. Adding an entry allows a deliberate delivery. It never starts one on its own. Removing the entry stops future deliveries.

Sharing this sign-in matters because it lets the receiving computer access the same service functions as the lead. The sender checks the exact computer before sending. The normal setting for sharing everything stays off.

If the connection breaks, the sender records what it knows and checks the result before anyone tries again. A saved entry alone cannot show that the worker is using it. The team still has to check that the worker accepts a real service request before assigning a test.

The team schedules the delivery when no other program is changing saved sign-ins on the worker. That prevents two changes from undoing each other.
