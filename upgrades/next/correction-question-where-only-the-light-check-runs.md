# A reply that only corrects an earlier one also comes back where only the light check runs

## What Changed

An agent with only the light check gets a reply back that merely corrects an earlier one.

## What to Tell Your User

Your agent now checks its own replies before sending, so that you no longer get messages that only take back an earlier one; this uses about 4,700 tokens of your Claude or Codex subscription per reply, pauses by itself when your usage is high, and can be turned off by asking your agent. Agents that have only Gemini do not have this check yet.

## Summary of New Capabilities

- Before a reply goes out, an agent with a Claude or Codex subscription asks one short question: does this reply only take back something said earlier, or give a result whose own check still runs? If so, the agent gets it back once with a hint, and can send it unchanged with a reason. It uses about 4,700 tokens for each reply, pauses while the quota for low-priority work is used up, and can be turned off. Where the stronger check runs, the question is asked only when that check gives no answer in time.

## Evidence

Measured on Claude before the change with the same question, 450 answers: all 72 corrections were caught, 1 of 119 ordinary messages came back. Of 20 fresh warnings one came back once, in one of two runs; its writer then sends it with the reason. The middle answer took 2.0 seconds, the slowest 5.8. Measured again with the built question on Claude, 230 answers: none of 63 messages that must go out was held, 51 of 52 corrections were caught in both runs and the last one in one of two; middle 1.8 seconds, slowest 7.8. On Codex the question caught all 72 corrections before it was built, handed back 2 of 63 messages that must go out once, and 81 percent of its answers came within ten seconds. As it is built, 115 cases asked twice: all 52 corrections caught in both runs, 3 of 63 messages that must go out handed back, two of them in both runs, 82 percent within ten seconds. Where an answer is late, the reply goes out unasked. Gemini was not measured and is off. To be looked at after the installation: how many replies are asked, how many come back, and whether each of the first ten that came back was rightly handed back, counted apart for the question that stands in for the stronger check. With a stand-in model: a correction is handed back with the existing hint, an ordinary reply goes out, and what the ordinary check finds comes first. An error, an unreadable answer, another rule and silence all let the reply go out, after ten seconds at the latest. Each time exactly one engine is asked: Codex where only Codex answers, and with both the one the agent runs on. When the stronger check gives no answer, the question starts beside the light one, hands a correction back with a mark of its own, waits six seconds at most, and is asked while the brake is on too. When the stronger check answers in time, it is not asked. Not asked otherwise: brake on, brake unreadable, switched off, only Gemini, no subscription, no writer who can react. Over the real route of the app a correction is held once and goes out on the second try with its reason. Thirteen cases fail without the change. That a real model answers rightly is not shown by these cases but by the measurement above.
