# Recommended services, in plain words

## What this is

An Instar agent works better with some outside services, like Tailscale or Bitwarden. Justin asked for two things. Each service needs a backup, so no agent depends on it. And each new user should be offered them: on yes the agent does the setup, and on no the agent respects that, using judgment about when an offer is worth making again.

## What already exists

Instar already records whether a person accepted or declined an optional feature, but it can't carry this rule. A no can come back on its own or be erased, any part of the agent can claim you said yes, choices stay on one machine, and real problems don't trigger anything. So these services get their own small record, using the same building blocks.

## What is new

- **A list of services.** Each entry says what the service is for and what the backup is, and whether anyone has actually tested that backup.
- **One short offer.** After the agent's first result has reached you, it offers at most three services that fit something you wrote, one line each. You can ask for the details, or for all of them. Each service is offered once. An unanswered offer isn't sent again, but stays in the dashboard and app.
- **Saying yes.** A confirm page on your phone says what leaves your machine, who gets it, and what it costs. Only you can approve it. From there, everything is the agent's job until it has proven the service works: researching it, creating the account, getting the key and setting it up. You only ever approve decisions or supply credentials. The agent can fully manage your own accounts, like an executive assistant, can use accounts of its own, or both, and that's your choice.
- **Saying no.** One tap, and it sticks. Anything already running stops, and you're told about any copies left behind.
- **Coming back after a no.** An offer can return for a real problem, such as your address going down three times in a day. It can also return for a change that matters to you, or after a long cool-off of at least 90 days if there's good reason to think your answer would differ. When you say no, you can tap a reason such as cost or privacy. The agent weighs that, and firm limits sit behind its judgment. The cool-off doubles after a second no, these re-offers stop after three, and there's at most one re-offer a day. The agent's judgment starts in practice mode, so at first only real problems bring an offer back. If unsure, it doesn't ask. Each offer says why it's asking now.

## Safeguards

- If every AI subscription is down, the setup and the offer after a real problem still work, because they don't need AI. The first short offer waits, because a small AI call chooses what fits you.
- A GitHub backup must be private, or the agent won't send anything to it.
- Your choices follow you across machines.

## What it can't do

- Offering a service doesn't give it a backup. Local AI, an off-machine copy that needs no account, on-machine voice and email each need their own build. Justin's first request isn't finished until those ship.
- Apple alerts and npm have no replacement.

## What needs deciding

Nothing is open. Justin confirmed Jev and email go on the list, and told the agent to use judgment on re-offers. The 90-day and one-a-day limits are the agent's picks, and they're easy to change.

## What step 2 adds

The list of services now exists in code, each with what you get, what leaves the machine, the cost, the account and the backup. The dashboard shows it on "What I'm allowed to do", and nothing can be chosen there yet. Four plans cover the five backup gaps, because one off-machine copy closes two of them. One thing moved: the plain fixed message for when every AI door is down was meant to come earlier, and now ships in step 4 with the only offer that needs it.

## Saying yes or no

The confirm page takes either answer, with your PIN. A no stops the agent setting a service up or offering it, and cancels any earlier yes. If the service is already running, it stays on, and the page tells you that before you tap. The way to stop a running service has to ship before any service can be chosen.

## Known limits of the first list

The groundwork can tell when a platform first accepted a reply, but that reply might only be a quick "got it", not useful work. A reply sent from another machine may not be seen by the machine that would send the offer. WhatsApp cannot confirm delivery yet. On a new agent your phone can confirm that it displayed a reply in a private app conversation. Without an owner Telegram topic, the list can arrive there. You choose what to set up on the dashboard with your PIN. These values also stay on one machine for now. The list is on for new agents with these limits, so it can follow a quick "got it", and it does not come where delivery cannot be proven. One setting, `recommendedServices.offers.enabled` set to false, turns it off.

## Voice notes: the free way first

An agent that can't read voice notes says so in one sentence and offers to set that up on your computer for free. No account, no page and no PIN are needed, because nothing leaves the computer. You say yes to voice notes, the agent tells you how big the download is, and starts. The services with an account stay available when you ask for the other ways, with their cost and your PIN as before. An agent that already reads voice notes doesn't mention any of this. If you say no, it isn't offered again.

## Stopping setup

If you stop a setup session, by an emergency stop or by ending it from the dashboard, it stays stopped. The regular check won't restart it. A plain reply in that conversation brings it back, and so does saying yes again on the service's page.

Some services cost money before they work at all. Jev is one: TypeSafe won't give a new account a key until credits are added, so the offer says that up front and setup asks you before anything is paid.

## Asking again after a real problem (rollout step 4)

The "real problem" part is on for new agents. Agents created before the first list stay out unless it is turned on there. Problems that can bring a no back once so far: a voice note nothing on the machine can read (asks about voice transcription again), a password or key the settings point at that is missing with no vault (asks about Bitwarden again), a restore from a backup kept on the same machine with no copy anywhere else (asks about the GitHub backup again), and the web address going down three times in a day (asks about Tailscale, or a Cloudflare fixed address once Tailscale is set up). The details are in `recommended-services-reoffers.eli16.md`. The judged part (a change that matters to you, or a long cool-off) comes next.
