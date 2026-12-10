# Session-start and Needs-you stall fixes (car 2), in plain words

After stall car 1, about one session start in six still froze Echo's server for 10 seconds or more, and the phone's Needs-you refresh still cost about 1.7 seconds of frozen server every 27 seconds. This car removes four more pieces of that work.

When a session starts, the start hook sends fixed words such as "topic" and "session-start". Echo treated them as search words, so every start searched its whole memory for the word "topic". Now those words are ignored for searching; playbook items meant for session start still load. The Chief of Staff view was rebuilt in full on every phone poll even when nothing had changed; now it is rebuilt when its journal changes, or after at most 10 seconds. The document list sorted each document's history in a slow way and looked up who may read every document on the agent, including ones in other conversations; now the sort is cheaper with the same order, and other conversations' documents are skipped before the lookup.

Nothing is deleted, nothing new is switched on, and undoing the commit restores the old behaviour.
