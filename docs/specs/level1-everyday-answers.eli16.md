# Everyday answers take one checked tap (plain-language overview)

## What this change is

Some everyday answers Justin gives his agent ask for more than they need. In the iPhone app, each of these asks for Face ID:
- answering a work card's question;
- taking a card off hold or out of the archive;
- letting the agent start one ordinary card;
- pausing, ticking off or finishing a tracked project.

On 2 December Justin approved a change, after Identity and Security agreed these particular answers need only one tap. The tap still has to be checked as coming from him and settle only the one thing shown. This spec builds that list. Where today's code cannot yet meet one of Identity's conditions, it builds less and says so.

## What already exists

- The iPhone app signs every action with its own key. For phones already set up to approve, the agent cannot use that key. Today the app also asks for Face ID for each of these taps.
- Justin's app already approves work cards with Face ID. On 3 December he started a new app version that way.
- Grouping suggestions in the app already take a single signed tap with no Face ID.

## What is new

- One short list in the code says which actions need only the phone's own signature and which still need Face ID. Anything not on the list keeps Face ID, so the list can only make listed things easier.
- On those listed actions, the app signs with the phone's key and skips Face ID. The server accepts that signature only for listed actions, only from Justin's own phone that is already set up to approve, and only once per one-time code.
- Each answer is recorded with how it was proven: one-tap phone signature, Face ID or PIN.

## The safeguards, in plain terms

- A phone added with the dashboard PIN, or the Mac app on the agent's own computer, never gets the one-tap path, because the agent could act through those.
- One-tap applies only to cards that stay inside the agent and run no custom code. A card that reaches outside, or runs custom app code, still asks for Face ID.
- If anything is unclear at the moment he taps, Face ID is asked for again.
- The phone's signature is tied to the exact item and a one-time code. It can't be replayed, moved to another item, or passed off as a Face ID signature.
- Older app versions keep working and keep asking for Face ID until the app update arrives.
- The dashboard is unchanged. Its PIN is being fixed separately, because the agent can read it today.

## What it doesn't cover yet, and why

- **Nothing switches on until the machines enforce a minimum version.** Identity and Security decided on 3 December that one-tap answers stay off until a machine running an old version can no longer act on cards. Otherwise such a machine, coming back after being away, could miss a later "stop" from Justin. That enforcement is being built separately; this change is built, tested and released now with the one-tap path switched off. Switching it on is a separate small step, taken only after that enforcement is live, Identity and Security confirm it covers machines coming back, newly added machines and rollbacks, and the switch-on tests pass.

- **Putting a card on hold, withdrawing an approval, reopening, archiving or marking it done** stay at Face ID for now. If one of Justin's machines were running an older version, it would not see such a tap, and it could carry on with work he had stopped. These taps get one-tap once the machines enforce a minimum version, which is being built separately.
- **Switching a chat's engine or model** stays as today. The agreement requires showing the real cost, and today nothing can reliably tell whether a chat runs on his plan or on a pay-per-use key. That is being designed separately.
- **Telegram buttons** that approve are not part of this. On Justin's setup, every Telegram tap reaches the agent through a relay whose key the agent can read. A safer relay is being built separately. Until then, each approval card arrives in his Telegram chat with a link that opens it in the app.

## What the reader needs to decide

Nothing new for Justin: he approved this list on 2 December, and the parts held back are held for the safety reasons above. Identity reviews the code before each part ships. The app session builds the app side. He'll be told what changed once his installed app skips Face ID for these taps.
