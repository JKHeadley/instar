# A run that stops at night is told in the morning

## What Changed

The message that a long run has stopped waits at night until eight in the morning, and does not come for a session that a person ended.

## What to Tell Your User

If a long task of your agent stops during the night, you hear about it at eight in the morning and not before. If you ended it yourself, you hear nothing. You do not have to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: a trial agent whose run stops in its night says it once at eight, and one whose session is ended on the dashboard says nothing. Three cases fail without the change. In one, a run stops at nine in the evening by the clock of the test: nothing is sent until eight, also across a start of the server, then the message comes once and not again in the day after. In the second, the planned time of the run ends before the morning: the message still comes at eight, but not when the run had worked again in between. In the third, the record of the session says that a person ended it: nothing is sent, also after that record is gone and the server has started again. When the run then works again and breaks off by itself, the message comes.
