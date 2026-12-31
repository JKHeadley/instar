# Ending the sharing of a file needs no approval

## What Changed

A call that can only end an existing sharing of a Google Drive file goes ahead without an approval request. Two exact calls count: removing one named permission, and switching the public link off. The whole input is read. A field more, a list, an empty value, another spelling or another tool is treated as before. A person who set this kind of action to "Don’t do this" is still obeyed, and an approval history that cannot be read still leads to a question. Each such call is recorded as admitted, not as done. The agent’s instructions say to be sure which file and whose access is meant, to read the permissions again afterwards, and to tell the person what was closed or that the result is unknown.

## What to Tell Your User

Turning off link sharing or removing one person’s Google Drive permission no longer needs a separate approval. Other access changes follow your existing settings. Turning off the link does not remove people or groups who have access of their own. The agent is instructed to check who still has access and to say if it couldn’t verify the result.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the first recorded rows of this kind, and that no approval request was opened for such a call. By 3 January 2027, 12:00 Pacific. Owner: Claude Builder Four, who builds the change. Three unit cases and one run through a real server fail without the change: one person, the public link by its permission, and the public link by its switch need no approval, also when the person chose to be asked first. In the run through the server no request is opened, each call leaves one row that says "not yet checked", a machine that is not the lead does not decide, and "Don’t do this" refuses both calls. Nineteen unit cases hold what still asks, among them a grant beside the removal, a list, the lowest role, a new owner and deleting the file. Two more hold the older decision of an unchanged setting and the two restrictions. These twenty-one are green with and without the change.
