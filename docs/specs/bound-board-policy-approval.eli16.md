# Bound board-policy approval, version one: in plain words

## What this is

The Work Board has a setting that lets work cards which only do work inside the agent start by themselves, without asking Justin each time. On 22 November Justin said "agent cards start". That cannot take effect today, for two reasons:

1. **The approve step is not connected.** An approval would be used up and change nothing.
2. **The request only names the setting.** It does not say which cards would start. Identity and Security ruled that one tap must never start work Justin was not shown.

## What changes for Justin

He gets one card and confirms once with Face ID. The card says, in 51 words: what he said on 22 November, that it now starts 448 waiting cards (it was 118) and then new agent-only cards, that anything sent outside still asks him, that the 28 paused cards stay paused, a recommendation, and that Decline keeps asking card by card and lets him say why. In Telegram, Approve opens the app's Face ID step; the dashboard PIN cannot approve this, because an agent can reach the PIN. Details lists every card and his record on earlier cards.

## How it works underneath

- **The exact list is fixed when the card is made.** Each waiting card is recorded by its id and a fingerprint of its content. The list is part of what his Face ID signs. The card is only made if the board is on the strict setting now. Since 25 December 2026 it can also be made when no card is waiting: the list is then empty, and his tap covers later agent-only cards only. The card says so.
- **Before his tap is used up**, the machine checks that the waiting cards are exactly the ones on his card, unchanged, that no other setting change happened, that the board is running and that the card has not expired. If the cards changed, his tap is not used and the card refreshes with the current list for him to look at again (at most three times before it waits for things to settle). If anything else fails, his tap is not used and nothing starts. The same check runs again just before anything is released.
- **His tap writes one record.** Its setting still reads "every card asks", and an extra part holds exactly the cards he was shown. The record only counts once it is safely saved.
- **Every machine of this release decides the same way, from that record alone.** A card starts only if it is in that extra part with the same content, or the server marked it as made after his tap. Cards with fixed names and the 28 paused cards never get that mark. A card edited after his tap asks again. This does not depend on clocks or on which machine leads, so two machines working at once still cannot start a card he was not shown.
- **Older machines simply keep asking, and keep syncing.** They ignore the extra part and read "every card asks". That covers a machine joining later, one being rolled back or restored, and one taking over the lead. Rolling back the whole release has the same effect.
- **The old unconnected request can only make things stricter.** Wiring the approve step would otherwise have switched on an older request that names only the setting, so that path now refuses to loosen anything, and open requests of that kind are closed.
- **Size.** The list must fit in one record (about 900 cards). Otherwise the card is not sent.
- **Only the machine that received his Face ID can use it.** That proof is a one-time code held only by that machine. If, during a network split, two machines each took a separate tap, both approvals cancel each other once the machines reconnect, and he is asked once more.
- **If a machine stops half-way**, it finishes within 15 minutes. If it cannot, it writes a record that cancels the approval. It tells Justin only what it can see for certain ("on this machine, nothing started from it"), and sends one correction if another machine turns out to have started cards.
- **One reply** confirms that the cards he was shown may start now, and that machines pick them up as they receive the change. It never promises an instant stop or start everywhere. Details shows which have actually started; "may start" is never reported as "started".
- **Turning it back** works from the dashboard as today. It only makes things stricter, and Justin is told in one line when it happens.

## What does not change

- An outward card always needs its own approval.
- The 28 paused cards stay paused and will still ask when their pause is lifted.
- Nothing re-asks him after he declines.

## What is left for later

A majority check between machines, a general gate for older machines, splitting very large lists, model-judged exclusions, extra duplicate checks, a paced start queue and a "this works now" message are follow-ups, tracked together as one commitment (CMT-2658), with owners and dates due 7 December. None of them is in Justin's path.

## What to decide

Nothing new for Justin. The independent review round has run and its findings are folded in. Identity and Security now reads this narrow version, including one point it must accept: that "every machine decides the same way from the record" replaces a single machine that starts cards. Then the code is built. The Chief of Staff chooses when the card is sent.
