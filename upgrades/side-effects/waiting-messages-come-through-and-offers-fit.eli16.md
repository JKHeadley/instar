# Waiting messages come through again, and first offers fit the person

**Change class:** correction — corrects: observed: a case on the code of 29 December 2026 shows that tries which never ended the old part that receives Telegram messages use up its limit of three restarts, so it stays old for a day; on 29 December 2026, three minutes after the first reply, a new person got one unasked message with nine outside services of six lines each; in a test on 29 December 2026 a refused message that came again was answered as delivered although the session never got it — surface: Telegram messages come through again by themselves after an update to another main version and the first offer of outside services in a chat, and one sentence on the page of a service and a message a person sends to an agent on Telegram

These three small changes are tested together.

The part of your agent that receives Telegram messages has to start anew after an update to another main version. There is a limit of three such starts a day, and until now tries that did nothing were counted too. Then messages could wait for a day. Now only a real start counts. If messages still wait after five minutes, the agent starts a repair and tells you once in plain words. When messages come through again, the notice closes by itself.

Your agent no longer sends you a long list of outside services. When something you write could be made easier by one of them, it offers that one in a single line, and at most three at a time. Ask for the details and you see what it does for you, what leaves your computer and what it costs, before you say yes. If you say no, it stays no.

The server notes each message as delivered so that it does not reach a session twice. It wrote that note before the message was handed over. If the session refused, the note stayed, and a second try was held back and answered as delivered. Now the note is taken out after a clear refusal, and the second try arrives, once.

To undo all three, revert the change.

## Only real restarts use up the limit, and the owner hears when messages wait

Imagine a house with a letterbox and an office. The letterbox passes every letter on to the office. One day the office moves to a new system, and the letterbox has to be fitted anew so that both understand each other. Until then the office sends the letters back, and the letterbox keeps them safely.

Normally the fitting takes a few seconds and nobody notices. To be safe there is a limit: at most three fittings a day, so that a broken box is not taken apart for ever. But the old count had a mistake. It also counted the times when the fitter came to the door and had to leave again without touching anything. After three such visits the box was left old for a whole day. The letters lay safe inside, and nobody told the owner anything they could use. There was one line full of technical words, about versions and ingress.

Now only a real fitting counts. A visit without work does not.

And if letters still wait after five minutes, whatever the reason, the office does two things. It sends somebody to repair the letterbox. Then it tells the owner once, in plain words: "I'm not getting your Telegram messages. The part of me that receives them didn't update properly. I'm repairing it, and I'll answer what you sent as soon as it works again." With it comes a link to a page where they can write meanwhile. If nobody could be sent, the words "I'm repairing it" are left out, because they would not be true. When letters come through again, the notice closes by itself, and the answer to the letter is the sign that all is well.

The old technical line is gone. Nothing else about the letterbox changes.

## A new person gets a few short offers that fit, not a long list

Imagine you move into a new house. On the first evening the neighbour comes over with a thick book. In it stand nine shops, and for each shop a whole page: what it sells, what it costs, and what you do if it is closed. "Which ones do you want?" asks the neighbour. You only wanted to eat supper. So you say yes to everything, or you close the door.

This is how it was with a new agent. Right after its first good piece of work it sent a long list of outside services, all at once.

Now the neighbour listens first. You say: "I would like to send pictures to my grandmother." Then the neighbour says: "There is a shop that can help with that. Shall I tell you more?" That is one line. If three things would help you, there are three lines, never more. If nothing fits, the neighbour says nothing at all.

If you want to know more, you ask. Then you hear everything about that one shop: what it gives you, what it learns about you, what it costs, and what happens without it. Only then can you say yes or no. A no stays a no.

And if you have not asked for anything like that in a whole week, the neighbour says one single sentence: there are a few extras, just ask if you ever want to see them. That is said once.

To choose what fits, a small helper reads your last few messages to your own agent, only those, and forgets them at once. If the helper is not sure, or does not answer, nobody bothers you.

To undo the change, revert it.

## A message a session refused may come again

When somebody writes to an agent, the server hands the message to the session that works on that conversation. The same message sometimes comes twice, because two parts of the program both pass it on. So the server keeps a short note: this message was delivered, do not hand it over again for ten minutes.

The note was written before the message was handed over. Sometimes a session refuses a message, for example because the server is just shutting down. Then nothing was typed, but the note already said delivered. When the message came again, the server held it back and answered that it had arrived. It had not.

Now the note is taken out again when the session has clearly refused. The next try goes through, and only once.

In one case the note stays: when nobody can say whether the message arrived. There a second try could reach the session twice, and the same request would be done twice. It is better to hold it back, as before.

Nothing changes for a message that arrives at the first try.
