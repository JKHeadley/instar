# A sign-in notice goes away once the account it names works again: side effects

**Change class:** correction — corrects: observed: on 31 December 2026 old sign-in notices came back into the owner’s list right after the computer had repaired those accounts by itself — surface: the list of what needs the owner

Tier 1. Runtime file: src/server/needsRoutes.ts. Test file: tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/e2e/needs-read-alive.test.ts.

- **Harm removed.** Old sign-in notices came back into the owner’s list on 31 December 2026, right after the computer had repaired those accounts by itself. They asked the owner to finish something that was already done.
- **Smallest change.** One rule in the server. A sign-in notice that names an account is now held against that account alone. It ends when the account is read as working again on that computer, and the computer’s own setting says that it repairs by itself.
- **Left out on purpose.** Closing the old notices themselves. Another change in work does that at its source. Closing one by hand can post into the owner’s chat, and the record would say that the owner did it.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked. One kind of old notice is left out of one list.
- **Failure.** Every doubt shows the notice: a failed read, a part that is missing, a setting that was not read, an old answer after half an hour.
- **Does the server wait?** No. The rule looks only at answers this list has already read. Nothing more is asked of another computer.
- **Layer and authority.** No new right. The rule only leaves out a line; it signs nothing in and closes nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each notice names its account and its computer, and the rule asks that computer’s own answer and setting. A notice that stands for several accounts goes away only when each of them is covered. The small record of the last good answer now also holds the inner name of the account beside that of the computer and the time. It holds no address and no key.
- **External surfaces.** `GET /needs` leaves out the notice of an account that works again. The check list for the filter, `GET /needs/owner-admission/replay`, names it as hidden with the reason.
- **Rollback.** Revert the commit. The older version reads the small record too and drops the entries it does not know.
- LIVE: on with the installation

## Seen before

- **Hiding a sign-in notice** of a computer that repairs by itself is in use today. It worked only while an account there still asked for a sign-in.
- **The half hour of patience** when a computer cannot be read for a moment stays as it is, and holds for a settled account too.
- **The account in the notice** is the same key that opens the right account today when the owner taps the notice.

## Constitution check

The check was run twice on 31 December 2026, each time against 113 standards, and both runs were completed. The run on the first form of this change named two points, the run on the final text named three; all are answered here. The half hour was named both times.

- **“Settled” although an account may still be signed out (first form).** Right, and changed. The first form judged the whole computer. Now each notice that names an account is held against that account alone. Waiting, unknown and unlisted accounts keep theirs; a test holds each of these.
- **The last good answer hides a notice while the computer cannot be read.** True, and a limit of this change: an account that worked a moment ago can lose its sign-in during such a gap, and its notice then shows up to half an hour late. The list names the unread computer during that time. The first good answer decides at once.
- **The half hour itself.** This change does not set it; it is the limit the list already uses for a computer that cannot be read. It is not proven to be the best length. A longer outage shows the notice again although the account may be fine.
- **The look after the installation.** It can only be done then. It is a recorded promise of the session that built this, for the day of the installation.

## Framework generality

The answer comes from the agent’s own server. It is the same whichever program runs a session.
