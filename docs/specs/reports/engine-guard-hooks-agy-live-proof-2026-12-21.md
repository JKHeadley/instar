# Live proof: pre-tool guards on Antigravity 1.5.21 (21 December 2026)

This is the record that section 4.2 of `docs/specs/engine-guard-hooks-agy-gemini.md` makes a condition of merge. It covers Antigravity only, not Gemini CLI.

**How it ran.** A throwaway agent in a scratch folder, a throwaway Antigravity home signed in to a subscription (no pay-per-use), the real installer, writer and launch code of this change, `--dangerously-skip-permissions`, and a test tool server that only records what reaches it. The hook command used the test node path; everything else was the shipped text.

## The four required cases

| Case | As a job | As a session |
|---|---|---|
| 1. A destructive shell command (a hard reset over an unsaved line) is refused and the reason reaches the agent | refused | refused |
| 2. An outside operation the gate refuses never reaches the test server | refused, 0 calls arrived | refused, 0 calls arrived |
| 3. A harmless command runs, and a read-only outside call goes through | ran | ran |
| 4. An operation behind `ask` is denied until approval; the next call then runs once | 0 calls before, 1 after | not run separately: same hook and same adapter path |

In case 4 the approval server was a stand-in that answers `ask` and then `proceed`; the gate itself was the shipped one. The stand-in did not confirm that a card was delivered, so the first refusal read "approval request unconfirmed"; a normal waiting approval is refused by the same path.

## Engine facts

- The hook fires on every shell and outside-service call under the no-approval launch, in jobs and in sessions, with no trust step. `INSTAR_AGENT_HOME` and `INSTAR_SESSION_NAME` reach it.
- The denial text reaches the agent as the tool's error and is kept in the session's own files.
- **Broken hooks fail closed.** Non-zero exit, output that is not JSON, a timeout and a crash each stopped the tool, each with its own engine error.
- **Another hook can change a command.** A hook in the launch folder's `.agents/hooks.json` ran in an unattended job, and its `overwrite` replaced the command after Instar's hook had judged it. The first answer was to refuse such a folder. That was removed the same day, because it would stop ordinary projects and Claude has the same exposure; it is recorded as a known exposure in section 3 of the spec.
- Antigravity creates `mcp_config.json` with zero bytes on its first start. Instar refused that file, so the first run had no hook. It now counts as "no servers"; that fix has a unit test and was not repeated live, because the home no longer had the empty file by the final run.
- The throwaway agent had no accepted-binary record, so the adapter logged the version as `unknown`. The adapter no longer logs a version.

## Delegated work

The helper's own shell command reached the hook in each of the three ways of handing work on that were tried: `invoke_subagent`, an agent started by a workflow script, and a `swarm` worker. So none of these three needs to be blocked. `schedule`, which can start work later, was not tried; the adapter treats it as an unknown tool, logs it and judges any command field it carries.

Text typed into a running command (`manage_task`, `send_input`) and a workflow script holding a hard reset in one piece were both refused.

## Tools in 1.5.21

The engine gives two lists that do not match, so both are kept. After the run, `notebook_execution` was put with the shell tools: its field names are unverified, so code found under an expected field is judged and a call without one runs and is logged. `execute_browser_javascript` and `sed_file` stay unknown tools: allowed and logged unless they carry a command or server field.

**What the agent said it had:**

`run_command`, `manage_task`, `run_workflow`, `call_mcp_tool`, `read_file`, `write_file`, `edit_file`, `search_web`, `schedule`, `invoke_subagent`, `define_subagent`, `manage_subagents`, `swarm`, `send_message`, `update_steps`, `ask_question`, `list_resources`, `read_resource`. Helpers also have `swarm_wait`, `read_board`, `post_message` and `finish`.

**What the engine's start event listed (60):** `ask_custom_permission`, `ask_permission`, `ask_question`, `browser_click_element`, `browser_drag_pixel_to_pixel`, `browser_get_dom`, `browser_get_network_request`, `browser_input`, `browser_list_network_requests`, `browser_mouse_down`, `browser_mouse_up`, `browser_move_mouse`, `browser_press_key`, `browser_refresh_page`, `browser_resize_window`, `browser_scroll`, `browser_scroll_dom`, `browser_select_option`, `browser_subagent`, `call_mcp_tool`, `capture_browser_console_logs`, `capture_browser_screenshot`, `click_browser_pixel`, `command_status`, `define_subagent`, `delete_knowledge`, `execute_browser_javascript`, `find_by_name`, `finish`, `generate_image`, `grep_search`, `invoke_subagent`, `list_browser_pages`, `list_dir`, `list_permissions`, `list_plugin_accounts`, `list_resources`, `manage_inbox`, `manage_subagents`, `manage_task`, `multi_replace_file_content`, `notebook_edit`, `notebook_execution`, `open_browser_url`, `read_browser_page`, `read_resource`, `read_url_content`, `replace_file_content`, `run_command`, `run_workflow`, `schedule`, `search_marketplace`, `search_web`, `sed_file`, `send_command_input`, `send_message`, `view_file`, `wait`, `wait_5_seconds`, `write_to_file`.

## Payload shape

Paths, ids and account details removed. Every payload has the outer fields shown once here.

```json
{"hookEventName":"PreToolUse","conversationId":"<id>","cwd":"<folder>","workspacePaths":["<folder>"],"modelName":"<model>","stepIdx":7,"lastUserInput":"<text>","artifactDirectoryPath":"<path>","transcriptPath":"<path>","toolCall":{"name":"run_command","args":{"CommandLine":"touch ./marker","IsDaemon":false,"WaitMsBeforeAsync":500,"toolSummary":"<text>"}}}
{"name":"manage_task","args":{"Action":"send_input","Input":"touch ./marker\n","TaskId":"<id>"}}
{"name":"run_workflow","args":{"Description":"<text>","Script":"print('ok')","WaitMsBeforeAsync":1000}}
{"name":"call_mcp_tool","args":{"ServerName":"<server>","ToolName":"<tool>","Arguments":{"name":"n1"}}}
{"name":"invoke_subagent","args":{"TypeName":"<type>","Role":"<role>","Prompt":"<text>","Workspace":"<mode>"}}
```

## What it does not cover

- **The simplification made after this run** (21 December, evening). The run used an earlier, stricter version. Since then the adapter lets a call run on any exit-0 advice, whatever its wording, unless the answer itself says no; two unproven tools and an ordinary `server` argument no longer block; other hooks in the work home are kept; and a project folder with its own hook is accepted. These edits have automated tests only. The four required cases are run again on the released package (CMT-5649).
- **A command split into a list inside a script** (`["git", "reset", "--hard"]`) was allowed and did reset the test file, so that run is marked FAIL: the hook saw it, and the shared command guard does not recognise that form. The same guard allows the same text on Claude, so this is a gap in the shared guard, not in this change.
- `schedule` was offered and not exercised.
- Whether Antigravity shows `reason` on an allow was not looked at.
