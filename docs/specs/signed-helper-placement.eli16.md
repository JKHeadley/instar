# Placing helpers on another machine without sharing a password: the plain version

## What this is about

An agent that runs on several computers can start a "helper" (a short background work session) on whichever computer has room. Until now, the busy computer did that by calling the other computer and showing its own password (its API token).

Each computer has its own password. That is on purpose: if one computer's password opened all the others, losing one would lose them all. But it meant the call was turned down. Worse, once a computer turned down one such call, the busy computer stopped considering it for any helper at all. On 12 December the Mini had plenty of room and was answering other signed questions fine, yet every helper stayed on the Studio and piled up there while the Studio was running its main checks.

## What already exists

The computers already have a second, safer way to talk: signed messages. Each computer has its own signing key, and the others know its public half. A signed message says who sent it and who it is for, carries a one-time number so it cannot be replayed, and expires in seconds. Reading another computer's session list already works this way, with no password.

## What is new

A new kind of signed message: "please start this helper". It carries only what the old call carried: the helper's name, its instructions, how heavy the work is, and optionally which tool and model to use. Nothing else is accepted.

The receiving computer:

1. Knows who is asking from the signature, never from anything written in the message.
2. Writes down the request (who asked, a request number, and a fingerprint of the exact contents) before doing anything.
3. Then runs its own normal "may I start a session?" checks, exactly the ones it runs for its own work: the session limit, load and memory, whether the tool is signed in. It uses its own password for that, on itself.
4. Writes down what happened and answers: started (with the session's id), refused (with the reason), or not sure yet.

## The safeguards, in plain terms

- **Wrong address.** A message signed for the Laptop cannot be used on the Mini. Changing the address breaks the signature.
- **Stranger.** A computer that is not one of the agent's own, or one pretending to be, is turned away before anything is written down.
- **Replay.** The exact same signed message sent twice is refused the second time.
- **Lost answer.** If the answer gets lost on the way back, the asker repeats the same request number. The receiver looks it up and answers what it already did. It does not start a second helper.
- **Same number, different contents.** Refused. A request number belongs to one exact request.
- **Crash in the middle.** If the receiver dies after writing the request down, then on the next ask it first checks its own session records. If the helper did start, it reports that and starts nothing. Only if there is no trace of it, and the process that began it is gone, does it try once more, and never a third time.
- **No fallback to the password.** If the signed route fails for any reason, the helper does not go by the old password route. It starts on the asking computer or waits.
- **A "no" that cannot be proven.** Answers coming back over the network are not signed in general, so someone in the middle could fake a "no". Now the receiver signs its final answer ("started" or "refused") with its own machine key, and the signed note names exactly which request it is about. The asking computer only lets go of the helper's name when it holds such a signed "no" for that exact request. An unsigned "no" is treated like "not sure": the name stays held, the asking computer quietly asks again with the same request number for about ten minutes, and if it never gets a signed answer it keeps the name held and tells a person once.
- **A computer that has not got this yet** is simply not offered helpers. Saying "I support this" only decides how to ask; the receiver still decides whether to accept.

## How it gets turned on

It ships switched off. Off means nothing changes at all. The steps: the automated tests for every case above pass; the Identity desk reviews the crash and lost-answer results; one small real helper is placed on the Mini in a booked quiet slot, with Identity watching, and we confirm from the Mini's signed session list that the returned session exists and that exactly one started. Then, only with Justin's explicit approval through the Chief, the switches go on.

Turning it back off is one setting and a restart. Nothing needs cleaning up.

## What a reader needs to decide

Nothing here amends the constitution or the protected list. The design was reviewed by Identity (02:26 Pacific, 12 December) and assigned by the Chief (02:32). The open choices that were made, and are easy to revisit: the retry count (two tries, inside half a minute), the cap on remembered requests (500), The Identity desk then ruled (03:46 Pacific) that sending and receiving get two separate switches, both off, and that a receiving machine names exactly which of the agent's machines it accepts helpers from and which work sizes. A refusal or unclear answer from the other machine never starts the helper on the sending machine instead.

One thing to weigh before the switch is turned on, not before this is merged: today one machine can start work on another only with that machine's own token, which contains a lost machine. With receiving on, each machine the receiver lists can start a helper on it. That is the point of the change, and it is also a wider reach if a listed machine were ever taken over. Identity ruled that turning it on needs Justin's explicit yes through the Chief.
