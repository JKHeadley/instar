# Pi gets Instar's safety check before commands (plain-language overview)

## What this change is

Instar can run its agent sessions on several AI coding programs, called "engines": Claude Code, Codex, Antigravity, Gemini CLI and Pi. On Claude Code and Codex, every shell command the AI wants to run first goes through Instar's dangerous-command guard, which stops destructive commands. A companion change (pull request 4249) adds the same check to Antigravity and Gemini CLI. Pi still has no check. Pi never asks permission for anything, so today an instruction hidden in a web page or a file could get a Pi session to run a destructive command with nothing in the way.

## What already exists

Pull request 4249 built one small program, the "adapter". It translates an engine's description of a tool call into the shape Instar's guard expects, runs the guard, and translates the answer back. If anything goes wrong inside it, it blocks the call instead of letting it through.

## What is new

- **A small Pi plug-in.** Pi lets a plug-in see every tool call before it runs and block it. Instar ships its own plug-in. It sends each shell command to the adapter and blocks the command unless the adapter clearly says "allow". If the adapter crashes, gives an answer that makes no sense, or takes longer than 20 seconds, the command is blocked. Commands a person types with `!` in a Pi window get the same check. Reading and editing files is not checked, the same as on Claude Code.
- **Instar's plug-in supplies Pi's shell tool itself.** Tests on this Mac found two ways something could change a command after Instar had approved it. One was another plug-in that runs after Instar's. The other was a Pi setting that adds extra text to the front of every command. So in sessions Instar starts, other plug-ins are switched off, and commands run exactly as checked, without any added text or a custom shell.
- **The person is told what was switched off.** If someone has their own Pi plug-ins, plug-in packages, a custom shell, or a command prefix set up, the agent tells them once, in their conversation. The message says these don't apply in sessions Instar starts and that their own Pi runs are unaffected. If a plug-in supplied their AI model, the agent offers to set the model up another way. Instar itself uses no Pi plug-ins.
- **One cost of working offline.** Instar's Pi sessions run with Pi's offline switch, so on a machine that has never run Pi online and has neither of the two fast file-search programs Pi uses, Pi's file-search tools return an error instead of results. Instar's Pi jobs already work this way.
- **Instar's quick one-off Pi calls get no tools.** Instar sometimes asks Pi a quick question for its own decisions. Those calls can currently run commands and edit files. After this change they can use no tools at all, the same as Claude Code's quick calls.
- **A fix that helps every engine.** When the guard received a command in one particular format, it read it with a Python helper. If Python was missing, the guard treated the command as empty and let it through. That affected Codex as well as the newer engines. Now the guard tries Node if Python fails. If it still can't read the command, it blocks it.
- **Risky commands come with a checklist.** At the stricter safety level, Claude Code lets a risky command such as a push run and shows the AI a short checklist. Pi now does the same: the command runs, and the checklist is put in front of its result.

## The safeguards in plain terms

- Before every Pi session or job starts, Instar puts its plug-in in place and checks that the adapter and the program that runs it are there. If that fails, the session doesn't start, and the person is told why.
- If the plug-in file disappears anyway, Pi refuses to start at all, so a session never runs unchecked.
- Before the change merges, it is tested on a throwaway agent with a stand-in AI, so no real account is needed. The stand-in asks for a destructive command, and it is blocked. It asks for a harmless one, and it runs. Plug-ins and settings that try to change a command have no effect.
- If the change ever has to be undone, the undo removes only the Pi part. Antigravity and Gemini keep their guard, and Pi sessions already running are never left blocked.

## What you need to decide

Nothing. This closes a safety gap so that Pi matches Claude Code and Codex. It follows what you said on 1 December about not slowing new engines down with unnecessary limits. Those words were about Antigravity, and this change applies them to Pi. The trade-off is that sessions Instar starts ignore a person's own Pi plug-ins, packages, custom shell and command prefix. Anyone who has these set up is told once, plainly. If their AI model came from one of their own plug-ins, the agent offers to set it up another way.
