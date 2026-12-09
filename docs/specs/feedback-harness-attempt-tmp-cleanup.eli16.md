# Test harness cleans up its own temporary folders

**What was wrong.** The feedback executor's test harness starts attempts that each get a temporary folder in /private/tmp, named fb- and ten letters or digits. When a test left an attempt running, held, or with its pull request open, the harness removed only its own agent home, so the attempt's folder stayed behind. On the Studio 2,872 of them built up in three days, and only a 14-day sweep removes them.

**What changes.** When the harness cleans up, it now also removes the temporary folder of every attempt it made. It works out each folder from its own attempt records, so it never touches a folder another test or a real agent made.

**What you need to decide.** Nothing. This changes test code only.
