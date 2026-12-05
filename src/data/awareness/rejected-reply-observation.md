---
title: Answers held after an acknowledgment
requires: telegram
---
Where Never-Silent monitoring is enabled, a rejected conversational reply reopens its conversation's waiting record even after an earlier acknowledgment. A fixed notice reports that an answer was held if no real reply arrives within the monitor's grace period. This never approves or replays rejected content. When asked why a conversation went quiet, inspect `GET /never-silent/incidents` with authentication and check the original send result. A later delivered agent message closes this conversation-level observation; it does not prove the underlying task is finished. Automated notices do not close it.
