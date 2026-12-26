- **Harm:** when an agent's server stops and cannot be repaired, a neighbouring agent is asked to tell the person. That notice was checked like an ordinary alert and refused because it asked no question. A general sentence went instead, and it was only put on a list, while the watchdog counted it as delivered. The person did not hear that an agent no longer answers.
- **Smallest change:** the few outage sentences are fixed word for word and need no model to pass; they are sent, not only stored; and a small note per agent makes it one message per outage and one when the server is back.
- **Left out on purpose:** when a server counts as down, what is repaired and how often, the check of every other alert, the credential wall, an organization's own rules, and the limit on notices.

# Side-Effects Review — Group: when an agent's server is down, you now hear it, and hear once more when it is back

**Version / slug:** `group-server-outage-notice-reaches-the-person`

**Change class:** correction — corrects: observed: on 26 December 2026 the notice of the fleet watchdog that the server of an agent is down was refused for asking no question, its substitute was only stored, and both were counted as delivered — surface: escalate_via_peer in src/templates/scripts/instar-watchdog.sh and POST /attention in src/server/routes.ts

## Summary of the change

A new module lists the fixed alert texts. POST /attention skips the tone gate for an exact match only, after the credential guard and the organization check. The hub policy admits the watchdog's outage and recovery, and the adapter sends these fixed texts, and no others, with the class agent-cannot-operate. The script asks whether a launcher runs the server of an agent, because helper jobs often name the same folder, records the start, probes once more before sending, sends once per outage, tells the recovery and closes the open item. DegradationReporter's substitute claims a repair only when one was tried. Tier 1.

## Composition

The single member is upgrades/side-effects/server-outage-notice-reaches-the-person.md, with its plain record upgrades/side-effects/server-outage-notice-reaches-the-person.eli16.md and its release fragment upgrades/next/server-outage-notice-reaches-the-person.md.

## Decision-point inventory

One: an exact match with the list passes without a model. It is a comparison of fixed words that people have read; everything else keeps the check it had.

## 1. Over-block

A name with a space or an accent does not fit the fixed form. The name is then left out and the sentence without a name goes out.

## 2. Under-block

Whoever holds this server's own token could put up to 64 letters, digits, dots, dashes or underscores in the place of a name. The credential wall still reads them, and such a caller could already send any text as the agent.

## 3. Level-of-abstraction fit

Simplest sound route: the texts stand beside the route that lets them pass, the choice what reaches the person stays in the hub policy, and the state of an outage stays with the watchdog that sees it.

## Framework generality

The watchdog and the route work the same for every framework. No difference between claude-code, codex-cli and gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The limit of three such notices in ten minutes stays: the fourth is answered with pending and goes out in a later round. Where only chosen notices are sent, this one is sent without being chosen, as a full disk is; if the owner said that attention items stay quiet, it is only stored. Every attempt to send counts for itself, so a second outage and a failed send are not taken for a repeat. The installed script is replaced on update when it differs, as before. Older neighbours that do not name the delivery count as before. Older scripts keep their words, which are on the list.

## 6. External surfaces

Two short messages in the existing alerts topic. The answers of POST /attention and GET /attention/ID carry one more field, delivery: sent, stored, unknown or pending. No new route and no setting. The watchdog keeps up to two small files per agent while an outage is open or its end is not told yet.

## 7. Multi-machine posture

The watchdog runs on each machine for the agents installed there and speaks through a neighbour on the same machine. Its note about an outage stays in its own state folder there. Nothing is sent between machines.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

An outage that cannot be repaired is sent to the alerts topic of the person once, with its start, and its end is sent too. That it is sent is proven up to the network call. Checked on 26 December 2026: with the rule as it is, alerts that only inform were refused in 4 of 12 readings. A run of the changed script with invented agents gave one message after the third look, none in the fourth, and one after the server was back.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. The rounds of the watchdog stay every five minutes with half an hour between repairs; each outage sends one notice and one recovery, a refused one is tried again after half an hour, and an owed recovery ends after one day.

## Evidence pointers

tests/e2e/fleet-watchdog-outage-notice.test.ts, tests/integration/fixed-health-alert-route.test.ts, tests/integration/fleet-watchdog-escalation.test.ts, tests/integration/watchdog-bind-fail-escalation.test.ts, tests/unit/degradation-reporter-self-heal.test.ts, tests/unit/attentionHubPolicy.test.ts. Checked on 26 December 2026: with the rule as it is, alerts that only inform were refused in 4 of 12 readings. A run of the changed script with invented agents gave one message after the third look, none in the fourth, and one after the server was back.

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

## Second-pass review

**Reviewer:** Ladder Operations, which did not write the change, read the source and the script whole, and then each later difference up to this head. No Security Stalls read the code of the head before the last difference. One Decision Card read the meaning of every fixed sentence. Claude Builder Three wrote the change and this summary of the readings.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is in the runs named in this record, not in this reading.

1. The readings found two real faults, both repaired and held by tests. First: where only chosen notices are sent, a second outage of the same server within six hours counted as a repeat and was not told, and a send that failed once was held back too. Every attempt now counts for itself, and three cases hold that.
2. A text passes without a model only when every word equals the list and the same name stands in the id, the title and the summary. The credential wall runs before that.
3. A notice counts as sent only after Telegram took it. It is sent once, because the server and the watchdog both note that it was sent. The limit of three in ten minutes still holds.
4. An owner who chose that attention items stay quiet is not written to. The notice is then stored, and the watchdog stops asking.
5. A healthy look ends the outage first and tells it afterwards. The agent is looked at once more right before a notice is sent, and a paused agent is neither counted nor told.
6. A neighbour that speaks for another agent no longer says that something stopped on its own end.
7. Second: helper jobs that name the folder of an agent counted as servers, so one outage gave several notices. A launcher now counts as a helper only when the agent's own launcher exists and names the same folder, or when it names no agent at all. Everything unclear is still told.
8. A third reading found that a neighbour which has not been updated yet refuses both new texts, so nobody would have been told. The words it takes are now sent third, and only for an outage. Where the settings of an agent cannot be read, nothing answered, so the outage is not ended. No Security Stalls read this last difference: PASS.
9. A further reading by Increasing Throughput found two more points, both repaired and held by tests. The special way to the person hung on the source and the id only; it now hangs on the exact fixed text too. After a restart of the neighbour the word that a server is back could be lost; it is now left out only when it is sure that the notice of the outage never went out. Project Momentum asked for the same without a restart: a notice whose receipt was lost, or that the send store may still send, now has its end told too.
10. The package check asked for one line of data: the new file with the fixed words has to be listed as outside the certified delivery area. The line was added, Ladder Operations read this last difference, and all green cases ran again on the new head: PASS.

List of tests: the short list of this change may hold 60 integration files, so 20 named ones are not in it. They all ran green on the tested head, and they are named for the joined run, where they run again.
