# Retry once after an out-of-order refusal: the plain-English version

## What this change is

Echo runs on several computers, and they send each other a steady stream of small signed requests: "I'm alive", "I still hold the lead", "here is a message for one of your sessions". To stop someone recording a request and playing it back later, every request carries a number that goes up by one each time. The receiving computer remembers the highest number it has accepted from each sender and turns away anything with a lower number.

The trouble is that requests don't always arrive in the order they were sent. Two can leave at almost the same moment, maybe over different network paths, and number 151 can arrive before number 145. The receiver accepts 151, then turns away 145 as if it were a replay, even though 145 was perfectly genuine. That happens about 1,300 times a day across Echo's computers, and sometimes the request turned away is a real message, which is then lost. One was lost this morning at 8:23.

## What already exists

The receiver's check is good, and it keeps accepting and refusing exactly what it does today. When it turns a request away, it does so before doing anything the request asked for, so nothing ran.

## What is new

Three small pieces.

First, the numbers. Each computer runs more than one program that sends these requests, and each program counted from its own starting point, so one program could leave another's numbers far behind. Now every program uses "the current time, or one more than last time, whichever is bigger", so their numbers stay close together.

Second, the receiving computer signs its refusal. When it turns a request away only because its number was too low, it adds a signed note saying "I refused exactly this request, and it did not run". It also writes that request down as used, so the exact same request can never sneak in later, even after a restart.

Third, the sending computer checks that signed note. If the note is genuine and names exactly the request it sent, it signs the request again with a fresh number and tries exactly once more. Every place that sends these requests goes through one shared helper, so none of them can forget to do this.

## The safeguards

- The receiving computer accepts nothing it would turn away today. Writing the refused request down as used makes it slightly stricter, never looser.
- A fake refusal from someone on the network cannot trigger a retry, because only the receiver can sign the note.
- It retries once, never in a loop, and never on any other kind of refusal.
- The list of used request numbers is now tidied safely. The old way rewrote the file in place, so a crash at the wrong moment could lose recent entries; that was true on every machine before this change. Now a new copy is written and saved first, then swapped in, so a crash leaves the old list whole.
- The retry fits inside the time the first try was already allowed. If too little of that time is left, it doesn't retry. So a step that must finish by a deadline, like renewing which computer is in charge, never runs late because of the retry.
- Nothing can run twice: the first attempt was refused before it ran, and is now marked so it can never run later.

## What needs deciding

Nothing new from a person. The Chief of Staff chose this sender-side option and ruled out loosening the receiver, which would need Justin's yes. The receiving computer's two small changes (signing its refusal and writing the refused request down) do not loosen anything; Identity and Security Levels checks them as owner of machine sign-in.
