# A message starts a conversation that nobody closed on purpose

## What Changed

A message for a conversation without a running session waited five minutes and was then given up, unless a person happened to write there. It now starts the conversation once through the existing quiet start path, and the running retry delivers it. Only ends that nobody chose count: closed for age or as idle, gone when the server came up, or lost because the machine started again. Not started: after a stop by the operator, counted from the start of the last session, until the operator writes there again; when the conversation is paused, finished, stood down or held by another machine; for a message sent as a report; for the first message a started session sends itself; in the first 90 seconds after a server start; when fewer than three session places would stay free; more than once per conversation or six times in all within an hour. A fact that cannot be read means no start. The answer of the send tells the sender which limit applied.

## What to Tell Your User

When one part of your agent asks another part that has gone to sleep, that part now wakes up and answers. Before, the question was lost after five minutes. What you stopped or paused stays asleep.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on 25 December 2026 from the stored messages and the record of ended sessions of 7 days: 54 messages given up because no session held the conversation. 52 of them had an end reason that would be eligible now. That is a count of end reasons only, not of starts: the old records carry no report mark, and the other limits still apply, above all the three free places. The other 2 ended without a restart of the machine and look like a close on purpose; they stay uncovered. Outside the test runner each of the 28 conditions was taken out once, and each time at least one case failed. 34 cases are new or changed, 24 of them are planned to fail without the change. 31 use the real message store, router, address search, retry and stored limits with made-up sessions and a stand-in for the start: the message arrives in the started session exactly once, each limit with its opposite, the hourly limits after a server restart, two messages at the same moment, the order start, stop by the operator, close as idle, message, and a stop that could not be stored. One case sends through the real HTTP route of a running server. One checks the connection in the server start, and one that a pause is read from the complete record. The first run without the change ran no test, because that version did not build: the new part was in it, but one type it reads was not. The type was added there and the run repeated; the version with the change stayed as it was. The second run failed in the 24 planned cases and in one older case: a new case had left two waiting messages for the made-up session the older one uses. The new case got a session of its own, and both versions run again. A real start on a real machine was not tried.
