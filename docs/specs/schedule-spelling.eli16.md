# Recognize personal schedule creation from the live connector

An agent creating a personal reminder can use either spelling sent by the connector. A missing default permission alone no longer triggers a private approval prompt for the second spelling.

A session tried to set up its own recurring report. The server already allowed that kind of request under the default policy. The tool menu used one underscore before the word create. The actual call used two. The server missed the match and put the report on hold. The request was later withdrawn because another report covered the same need.

The server now recognizes both exact names. It checks that the right machine is handling the request first. It still respects an explicit decision to block the request or ask you. This applies only when creating a schedule. Opening a task to read its details or changing an existing task still gets checked. The server cannot tell who owns a task from its number alone. No schedule starts on installation and the withdrawn request stays withdrawn.
