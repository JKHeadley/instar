# A decision document's answer comes back to the conversation that asked

## What happened

On 2 December the Chief of Staff conversation asked Justin to approve a plan. It wrote the plan as a document with one question on it, and Justin tapped Approve on his phone at 19:28. His approval message, and the short notice the agent's own session gets, both went to Lifeline, his general catch-all conversation. They did not go to the Chief of Staff conversation that had asked. The Chief only found out because another session happened to pass it on. An answer that lands somewhere else is as bad as no answer: the asker keeps waiting, and the owner thinks they have already replied.

## Why it happened

A document always lives in one conversation, its home. When the owner answers a document's question, the phone sends the owner's answer message to that home, and the server tells the session running there. That part is right.

The problem was how the home was chosen. A session that works for the owner directly, such as the Chief of Staff or a project topic, is allowed to make documents anywhere the owner alone can see. When it made a document without naming a home, Instar did not use the session's own conversation. It used the owner's default conversation, which is Lifeline. So the question was asked from the Chief of Staff topic, but the document's home, and therefore its answer, was Lifeline.

## What changes

When a session like that makes a document without naming a home, the home is now the session's own conversation, as long as that conversation belongs to the owner alone. The owner's answer message and the agent's notice follow the home, as before, so they now come back to the conversation that asked.

Nothing else moves:
- A document made with a named home still goes where it was named.
- A session whose conversation is shared with team members still gets the owner's default conversation. A private document never lands where other people can read it.
- A session with no conversation at all, such as a scheduled job or the lifeline, still gets the owner's default conversation.
- Documents that already exist keep their home.

## Why this is safe

This only changes the default home that a document gets when it is made. Instar already checks that a document made by an owner-level session lives in a conversation of the owner's alone, and that check still runs on the new default. Nothing about who can read, comment on or decide a document changes. If the change were wrong, putting the old default back is a one-line revert. Documents made in the meantime would simply keep the home they were given.

## What you need to decide

Nothing. This is a correction of where answers are delivered, with no new setting or permission.
