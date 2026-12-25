# Jobs stay inside, the server returns sooner, logins renew and cards do not push

**Change class:** correction — corrects: observed: on 25 December 2026 a Codex 0.180.0 job started with the options Instar uses made a file outside its sandbox in 3 of 3 runs; two reports of 22 and 24 December 2026 (62db09a9, abffc83d) that a dead server was started again only after 67 to 373 seconds, because one answer of tmux was not known; five of five project confirmations on 25 December 2026 labeled directions as Recommended and filled only Not yet, suggesting an answer the agent had not chosen; one signed-in account on one machine had no usage reading for more than a day, while other machines read the same account — surface: background jobs on Codex and the supervisor of the server and project cards on the dashboard Work board and the reading of how much of an account is used

These four small changes share no file and are tested together.

Background jobs on Codex run in a sandbox: they may write in their own work folder and nowhere else. A new version of Codex lets an automatic check approve requests to leave it, although no person has seen them. One more setting in the start line tells Codex never to do that. For the older version nothing changes.

When the server has ended, a supervisor starts it again. It asks the program tmux whether the session of the server is still there. When that was the last session of all, tmux gives an answer that the supervisor did not know, and minutes could pass. The supervisor now knows this answer too. When no answer comes at all, the server still counts as alive.

A project card asks whether the work is really done. Its directions stood under the heading Recommended, and only the button Not yet was filled. That looked as if the agent wanted you to wait, although nobody had said so. Now the three answers look the same, and beside Not yet you read when the question comes back. If an agent really recommends something, it still stands out.

The agent regularly looks at how much of each account is used, so that it can choose well. If a login had expired, the provider sometimes answered that there were too many requests instead of saying that the login was over. The agent then waited instead of renewing the login, once for more than a day. Now it looks at the date and renews the login, at most once for each expiry.

To undo all four, revert the change.

## A sandboxed Codex job stays in its sandbox

Instar can run background jobs on Codex, a coding agent. Such a job often reads text that comes from outside, so it runs in a sandbox: it may write in its own work folder and nowhere else on the computer.

Sometimes a job wants to do something that the sandbox forbids. Codex can then ask for permission to step outside. In a background job there is nobody to ask. Until now Codex therefore refused, and the job had to stay inside.

Codex 0.180.0 changed this. In such runs it now lets an automatic check approve the request. So a job can ask to leave the sandbox and be let out, although no person has seen the request.

We measured it before installing the new version. We started Codex with the options that Instar uses and told it to make a file in the home folder, outside its sandbox. With 0.180.0 the file was made in three of three runs. With 0.177.3, the version most of our machines use today, it was never made in three runs.

The fix is one more setting in the line that starts a job. It tells Codex never to approve such requests. With this setting 0.180.0 made no file outside the sandbox in two runs. For the older version nothing changes, because it already behaved this way.

Two kinds of sessions are not affected. Sessions in which a person talks with the agent start differently. And the small helpers that answer messages from other agents have full access on purpose, because their tools do not work in a sandbox.

There are other places that start Codex, for example short questions to a model. They have their own launch lines and are not part of this change. They will be measured with the new version as well.

There is no new setting for the user. To undo the change, revert it.

## A server that ended comes back in seconds, also as the last session

Your agent's server runs inside a program called tmux, which holds several windows. A small watcher asks tmux every few seconds: is the server's window still there?

If tmux says no, the watcher starts the server again. That takes a few seconds and usually nobody notices.

Now tmux can say no in different words. It can say that it does not find the window. It can say that it is not running at all. The watcher knew these.

But there is a fourth way. If the server's window was the last one and tmux is set to stay open without windows, it says: no current target. The watcher did not know these words. It thought: an unclear answer, so better do nothing.

That caution is right in general. A watcher that starts the server again at every unclear answer would end a healthy one. But here the answer is not unclear. Without any window there is no server.

So the watcher waited until another, slower check noticed that the server did not answer. That took one minute, in one case six.

Now it knows the fourth way as well. The words must fit exactly, and tmux must really have finished with an answer. Everything else is still treated with caution.

To undo the change, revert it.

## A project card gives each answer the same weight

Imagine you are asked whether the weekly report is useful. The old card put “Recommended” over a bright “Not yet” button. It looked as if the agent wanted you to wait.

Now you open the card to see three equally prominent choices. Next to “Not yet” you see “Asks again in 14 days.” You still confirm your choice before anything changes. The directions for replying are still there. When the agent actually recommends something, its recommendation keeps its usual place.

## An expired login is renewed after too many requests

Your agent can use several accounts. So that it chooses well, it looks every few minutes at how much of each account is used up.

To look, it needs a login, a kind of day pass. The pass expires after some hours. Then the provider normally says: this pass is not valid. The agent fetches a new one and looks again. Nobody notices anything.

But sometimes the provider gives another answer to an expired pass. It says: too many requests, please come back later. The agent believed that and came back later, with the same expired pass. That went on for more than a day.

Now the agent looks at the pass when it hears this answer. The date stands on it. If it has expired, the agent fetches a new one, as it always did after the other answer. If the pass is still valid, it was really too many requests, and the agent waits as before.

It tries this only once for each expired pass and writes that down before it tries, so that a restart does not begin it all again.

To undo the change, revert it.
