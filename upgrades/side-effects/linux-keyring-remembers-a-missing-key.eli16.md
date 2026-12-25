# Asking the porter once is enough

Imagine a caretaker who must open a cupboard many times an hour. Each time they first ask the porter: "Do you have the old key for me?" The porter's lodge is at the other end of the yard. While the caretaker walks there and back, nothing else gets done.

The porter does have the new key, and the caretaker remembers that for a minute. The old key does not exist any more. "No, there is no such key" is also an answer worth remembering. But our caretaker forgot it on the way back, and walked again for the next cupboard. On one of our computers they made this walk 1,537 times in five minutes. It took 184 of 223 seconds.

In real life the caretaker is our server, the cupboard is its encrypted store, and the porter is the keyring of the operating system, which is asked through a small helper program. The server has one main road. As long as it waits for the helper, everybody else waits too. Once it stood still for more than half a minute.

On a Mac this was solved some time ago: there the answer "no such key" is remembered for a minute. On Linux it had been left out. Now Linux does the same.

One thing we are careful about. Sometimes the porter does not say "no such key" but "I cannot look right now". That must not be remembered as "no", because later somebody might think there is no key and make a new one. The helper program tells the two apart: when it cannot look, it says why. Only the plain "no" is remembered. And before anything new is written, the server asks again in any case.

If somebody else puts a key into the keyring, the server may notice it up to a minute later. On a Mac that is already so, and it has not hurt anybody.
