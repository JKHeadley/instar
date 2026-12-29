/**
 * How an unattended run tells a person how it goes. New agents get it with the bundled skill; an agent that has the
 * skill gets exactly these passages replaced, so what somebody wrote into it stays.
 */
export const AUTONOMOUS_REPORT_TEXT = {
  skill: 'autonomous',
  changes: [
    {
      prior: "Send reports to the user's messaging platform at the configured interval.\n\n**How to send:**\n```bash\ncat <<'EOF' | .claude/scripts/telegram-reply.sh TOPIC_ID\nAUTONOMOUS PROGRESS (iteration N, Xh elapsed / Yh total)\n\nCompleted:\n- [task 1] ✅\n- [task 2] ✅\n\nWorking on:\n- [current task]\n\nRemaining:\n- [task 3]\n- [task 4]\n\nIssues: none\nFound (triaged): none\nEOF\n```\n\n",
      next: "Write as you would to a colleague: two or three plain sentences. First what is different now, then what comes next. If nothing changed, one sentence: what you are waiting for and until when. No iteration count, no task list, no ticks. Only what is checked counts as done; what still runs, you call running.\n\n**When:**\n- **A run a person started or asked for** (also when you cannot tell who started it): every 90 minutes by day, 8:00 to 21:00 in the person's time zone, and never more than three hours without a word. At night only what is urgent, unless they named an interval, asked for night reports or wrote in the last two hours. For a run a person started, these times count, not the general three updates a day.\n- **A run you started by yourself:** at most three real updates a day. Set `report_interval: \"5h\"`.\n- **An interval the person names** counts for that run, as they said it. Set it as `report_interval`.\n- **At once, always:** the result, a blocker only the person can lift, and why the run stopped.\n\n**How to send:**\n```bash\ncat <<'EOF' | .claude/scripts/telegram-reply.sh TOPIC_ID\nThe export now works for people with two addresses. Next I'm testing the import, which takes about an hour.\nEOF\n```\n\n",
    },
    {
      prior: "report_interval: \"30m\"\n",
      next: "report_interval: \"90m\"\n",
    },
    {
      prior: "6. Send progress reports at the configured interval\n",
      next: "6. Tell the person how it goes when it is due (see Progress Reporting)\n",
    },
  ],
};

/** The same for the script that starts a run. */
export const AUTONOMOUS_REPORT_SCRIPT_TEXT = [
  { prior: "REPORT_INTERVAL=\"30m\"\n", next: "REPORT_INTERVAL=\"90m\"\n" },
  { prior: "- Send progress reports every $REPORT_INTERVAL to topic $REPORT_TOPIC\n", next: "- Every $REPORT_INTERVAL by day, tell topic $REPORT_TOPIC in two or three plain sentences what is different now and what comes next. At night only what is urgent, unless the person named an interval, asked for night reports or wrote in the last two hours\n" },
];
