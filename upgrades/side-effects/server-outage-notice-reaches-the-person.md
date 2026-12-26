# When an agent's server is down, you now hear it, and hear once more when it is back: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the notice of the fleet watchdog that the server of an agent is down was refused for asking no question, its substitute was only stored, and both were counted as delivered — surface: escalate_via_peer in src/templates/scripts/instar-watchdog.sh and POST /attention in src/server/routes.ts

Tier 1. Runtime file: src/messaging/fixedHealthAlerts.ts, src/messaging/attentionHubPolicy.ts, src/messaging/NotificationSelectivityGate.ts, src/messaging/TelegramAdapter.ts, src/monitoring/DegradationReporter.ts, src/server/routes.ts, src/data/stageBCertifiedSet.ts (one line: the new file is outside that area), src/templates/scripts/instar-watchdog.sh, scripts/blocking-decision-surfaces-baseline.json, docs/notification-default-posture-baseline.json. Test file: tests/e2e/fleet-watchdog-outage-notice.test.ts, tests/integration/fixed-health-alert-route.test.ts, tests/integration/fleet-watchdog-escalation.test.ts, tests/integration/watchdog-bind-fail-escalation.test.ts, tests/unit/degradation-reporter-self-heal.test.ts, tests/unit/attentionHubPolicy.test.ts.

- **Harm removed.** When an agent's server stops and cannot be repaired, a neighbouring agent is asked to tell the person. That notice was checked like an ordinary alert and refused because it asked no question. A general sentence went instead, and it was only put on a list, while the watchdog counted it as delivered. The person did not hear that an agent no longer answers.
- **Smallest change.** The few outage sentences are fixed word for word and need no model to pass; they are sent, not only stored; and a small note per agent makes it one message per outage and one when the server is back.
- **Left out on purpose.** When a server counts as down, what is repaired and how often, the check of every other alert, the credential wall, an organization's own rules, and the limit on notices.
- **Over-block and under-block.** Over-block: a name with a space or an accent does not fit the fixed form; it is left out and the sentence without a name goes out. Under-block: a launcher that shares the folder of an agent and does not carry its name counts as a helper job, so its own failing is only written to the log. Whoever holds this server's own token could put up to 64 harmless-looking characters in the place of a name.
- **Failure.** If no neighbour answers, the next round tries again. If it is not certain that a message went out, it is not counted as told; the same neighbour is asked again for one hour, then any other. If the owner chose that attention items stay quiet, that covers this notice too: it is only stored. A word that a server is back is dropped after one day and logged. A neighbour that has not been updated yet refuses both new texts, so the earlier general sentence is sent in the words it takes; it may only store it, as before. It has no such words for the end of an outage: that message is tried again every half hour until the neighbour is updated, for one day at most. Where the settings of an agent cannot be read, nothing is asked, and nobody is told that its server is back. If the neighbour restarts while a notice is still pending, the same notice can come a second time; that is rare, and better than none. The same holds when only the receipt of a notice was lost: the send store remembers a sent text for 15 minutes, and a later round may send it again. After a lost connection two waiting messages are sent again each at its own time, so the notice of an outage can arrive after the word that it is over; both name the time of the outage, and the second names the time of the recovery. This limit is handled separately. A server forgets at its restart what it has sent, so after that the word that the other server is back is said in any case. If the owner closed an earlier outage of the same agent as “won't do”, a later one is not told, though its end may be. A neighbour without Telegram only stores the notice, and no other neighbour is asked.
- **Does the server wait?** No for people. The route may wait up to 15 seconds, instead of two, for the answer of Telegram, only for the watchdog, which runs in the background.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The watchdog runs on each machine for the agents installed there and speaks through a neighbour on the same machine. Its note about an outage stays in its own state folder there. Nothing is sent between machines.
- **External surfaces.** Two short messages in the existing alerts topic. The answers of POST /attention and GET /attention/ID carry one more field, delivery: sent, stored, unknown or pending. No new route and no setting. The watchdog keeps up to two small files per agent while an outage is open or its end is not told yet.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the watchdog script and its tests, the attention route, the hub policy, the notification limits, landed changes and open ones on the same files.
- **Found:** a try to change the rule that asks for a question was closed; the disk notice already uses the class for an agent that cannot work.
- **Differs:** nothing made the outage notice pass the check, reach the person and end with a word that the server is back.

## Constitution check

One completed run, 113 standards, eight possible points. One changed the text, seven are answered.

- **Live-User-Channel Proof Before Done.** Right. The record said that a notice reaches the person. What is proven is that it is sent, up to the network call. The text now says so.
- **Structure Decides Alone Only on an Exact Match.** Every word is compared with fixed text; only a name, a time and a number have a form. The route has always trusted whoever holds the token of this server, and such a caller could already send any text as the agent.
- **Judgment Within Floors, the name.** The form of a name refuses nobody. A name that does not fit is left out, and the sentence without a name goes out.
- **Judgment Within Floors, three in ten minutes.** This limit was there before and is not changed here. The fourth notice waits for a later round and is sent then.
- **Close the Loop.** The word that a server is back is tried again for one day. After that it would be old news; its end is written to the log on purpose.
- **Verify the State, Not Its Symbol.** True for a neighbour of an older version: it does not say whether it sent the notice. Asking it again and again would repeat the notice where it was sent. It ends when that neighbour is updated.
- **Always a Multi-Machine Entity.** The watchdog looks after the servers of its own computer. Two servers of one agent on two computers are two servers, and each can be down alone.
- **An Instar Agent Always Serves a Team.** The notice goes into the alerts topic that already exists, to the same readers as every alert before.

## Framework generality

The watchdog and the route work the same for every framework. No difference between claude-code, codex-cli and gemini-cli.
