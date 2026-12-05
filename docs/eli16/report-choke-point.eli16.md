# Cleaning problem reports at one door (ELI16)

When part of the agent fails and it switches to a backup plan, it writes a "problem report": a line in its log, an entry in a file on disk, a row on the health page, and sometimes a bug report sent to the Instar maintainers. Each report has a "reason", and about 400 places in the code fill that reason with the raw error message.

That was a privacy leak. When the agent runs a command-line program (for example the Claude command-line tool to make a judgement) and it fails, the error message repeats the entire command it ran, and that command includes the prompt: sometimes the very message a person sent. So private words ended up in logs, files and bug reports.

Fixing 400 places one by one would take a long time and the next new one would leak again. Instead, every report now passes through one cleaning step before it goes anywhere. The cleaner does four things: it cuts off everything after the words "Command failed:" (and any stack trace), it keeps a short list of fixed, harmless facts from what it cut (like "exit code 1", "ENOENT" or "database is locked"), it blanks out anything that looks like a password or key, and it shortens the reason to 300 characters. A normal short reason is left exactly as it was.

What already existed: the reporter, a shared password-and-key cleaner, and a separate cleaner used only on one internal path. What is new: the single cleaning step, a count per feature of how many reports needed cleaning (shown on the health page, so a leaking spot is easy to find), and a test that refuses any new place that builds a reason from a raw error message.

What it does not do: it does not change reports already sent or stored, and an error that repeats a prompt without saying "Command failed:" is only limited by the 300-character cap. Undoing it is a one-line revert.

As newer work was combined with the privacy filter, the scanner found more places where raw error details could still enter a reason field. The verification repair changes those fields to report short facts like a failure class or exit code. It keeps the original limit on allowed raw-error sites. The six focused test files passed, including the two checks that previously blocked the change.

The Antigravity sign-in handover names the step that failed after moving the sign-in. It distinguishes a backup exclusion failure, an account mismatch, and a sign-in it could not verify. Those reasons use fixed text so they can help with repair without carrying the account address or text returned by the backup tool.
