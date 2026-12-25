# A running session keeps its sending credential when the server restarts

When your agent works on a conversation, a session runs for it. To send an answer the session shows the server a credential, a long random word that it was given at its start. The server does not keep the word itself, only its fingerprint, and lets a message through when both fit.

The server restarts at every update. The sessions go on running. Until now the server gave each of them a new credential at that moment and laid it where a session can normally pick it up. The old one stopped working.

A private conversation on a Linux machine runs in a closed box, so that it cannot read what belongs to other people. From inside the box the new credential cannot be picked up. So after each update such a session went on with the old one, and every answer it wrote was refused until the session ended.

Now the credential simply stays. When the server starts, it looks whether the running session still holds the credential whose fingerprint is stored for exactly this session. If so, nothing is exchanged. If not, a new one is made as before.

The credential is worth nothing elsewhere: it works only as long as that one session lives, only on that machine, and it is cancelled when the session ends. A session that was started without a credential on purpose still gets none.
