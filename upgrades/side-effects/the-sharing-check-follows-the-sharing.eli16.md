# The check between an agent's computers reports the sharing of error reviews as it is

When your agent runs on two computers, it keeps an eye on whether both are set up in the same way. If one of them has a feature switched off and the other has not, that can explain why the agent behaves differently depending on where it runs.

One of the things it compares is whether the computers share the reviews of their errors. That sharing now runs by itself on every paired computer, unless somebody switched it off. The check did not know that. It still used an older rule that looked at whether the agent is a development agent, and so it could say "off" for a computer that was sharing all along.

Suppose Robin has a desk computer and a laptop, and both share their reviews. If one of them has the setting written down and the other relies on the default, the check could report a difference between them. Robin's agent might then look for a fault that is not there. The other way round, two computers that really differ could look alike.

Now the check asks the very function that decides whether the sharing runs. If sharing is switched off, it says off. If it is set to practise without sharing, it says practice. Otherwise it says live. There is only one rule left, so the two answers cannot drift apart again.

You do not need to do anything, and no setting changes.

To undo the change, revert it.
