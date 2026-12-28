# A port lookup without an answer is not a free port, and a red notice says what waits

**Change class:** correction — corrects: observed: on 27 December 2026 a full test run on a busy machine needed a second try, because the lookup of a port that was in use was ended after one second and its missing answer was read as free; on 27 December 2026 the message about a red main said that one change was held until it is green, while the hold was switched off and no change was held; on 27 December 2026 the phone layout test failed on Linux, where a scrollbar took 15 of 390 pixels — surface: agent setup and the message about a red shared version and one browser test

These three small changes share no file and are tested together.

When a new agent is set up on a busy machine, a question for a free port that got no answer in time no longer counts as a yes. The next number is tried.

When the shared version of the program fails a test, the message about it now says truthfully whether any change is waiting for it.

A test of the project page on a phone now measures the space that is left beside a scrollbar. The page itself is unchanged.

To undo all three, revert the change.

## A port lookup that was cut off no longer counts as a free port

Each agent listens on a number of its own on the machine, called a port. When a new agent is set up, the program looks for a number that nobody uses yet.

To be sure, it asks a small program of the system whether somebody listens there. That program had one second to answer. On a very busy machine one second can be too short. Then the question was ended without an answer, and the setup read that as: nobody is there. So a new agent could be given a number that is already in use.

This was seen on 27 December 2026 during a full test run on a busy machine: a test that keeps a number busy on purpose saw it given away.

Now a question that was cut off no longer counts as a yes. The program also gets three seconds instead of one. When no answer comes in that time, the setup goes on to the next number. On machines where the small program is missing or broken, everything stays as it was.

The whole search still takes no longer than five seconds, because the running server uses it as well when it connects to another machine.

Nothing has to be set, and agents that already run keep their number.

## The message about a red shared version says truthfully whether a change waits

All finished work of the agent lands in one shared version, called main. From time to time the whole of it is tested. If a test fails, main is called red, and the session that runs the line gets a message.

There is a switch for such a moment. When it is on, other changes wait until main is well again. When it is off, everything goes on as usual.

The message did not look at that switch. It always counted the changes that would have to wait and wrote that they were held. On 27 December 2026 it said that one change was held. The switch was off and the change was already being tested on another machine. Three sessions stopped what they were doing and looked for a standstill that did not exist.

Now the message asks the switch first. If it is off, the message says that nothing is held. If it is on, the number stays as it was.

It also says one more useful thing. Often the failing test has already been repaired by the time the message comes, because other work has landed in the meantime. The message now names a failing file that was changed later. That does not prove that the fault is gone, but it shows where to look first.

What counts as red, and what waits, stays exactly as it was.

For you nothing changes. The agent loses less time on a false alarm.

## The phone layout check accounts for the space that a scrollbar takes

The dashboard looks and works as before. The phone layout check now accounts for the space that a scrollbar takes. A browser may reserve part of the screen for a vertical scrollbar. In that case, a page that fits perfectly is narrower than the frame. A check that demands exactly 390 pixels can therefore report a problem even when everything fits. The browser compares the document width and the right edge of the long label with the space available inside the frame. It then forces the label onto one line and checks that the same measurement rejects it. If the text extends beyond the right edge of the phone frame, the page scrolls sideways, the expected wording changes or the private key appears, the test fails. It also fails if forcing the long label onto one line escapes detection. This case covers a single phone width and a long unbroken label. It does not detect clipping inside a smaller container when the text stays inside the phone frame.

To undo the change, revert it.
