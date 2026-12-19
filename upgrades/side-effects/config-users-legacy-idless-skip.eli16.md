# An old-style user entry no longer stops the server from starting (plain-English overview)

**Change class:** correction — corrects: observed: feedback item feedback-3a32ab39-f1a4-4f9e-a0fa-777eb1ce60a3 (an agent updated to 1.3.1720 crash-looped at boot: a legacy config.users entry with no id made the initialUsers merge throw "UserProfile.id must be a non-empty string" from the UserManager constructor, though users.json held the full record), first fixed in PR #3405 and re-cut on main 7ebf6d92 — surface: server startup with a legacy config.users entry

An agent reported that after updating, its server kept crashing as it started. Its settings file still listed a user the old way, with a name and a role but no id. The saved user list already had that person's full record. But the server tried to add the old entry as well, found it had no id, and stopped.

With this change the server skips such an entry and writes one warning. The warning names the entry and says how to fix it: add an id, or remove the entry if the user is already registered. Nothing from the skipped entry is saved, so the existing record is untouched. Other configured entries keep their existing validation and error handling.

## Seen before

- **Searched:** the user-loading code's history and open pull requests (18 Dec 2026).
- **Found:** PR #3405 (18 Nov 2026), the same fix written by the feedback executor, never landed; an earlier guard on the same step only covers test identities.
- **Differs:** this covers a real old-style entry, which still crashes on main.
