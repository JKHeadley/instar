# A check of an outgoing message is kept in full, not only the very short ones

Before your agent sends you a message, a model looks at it: is it clear, does it say something it should not? To find out later how often that look was wrong, what the model saw is kept for two weeks on the same computer.

There was a limit on how much is kept, 40,000 bytes. It was chosen with care, because a row in this record must not get too large: a row that is too large is cut, and other parts of the program then miss what they need from it.

On 26 December we looked at what had really been kept. Most checks were missing. The rules the model gets had grown, so nearly every ordinary message was over the limit. Only the very short ones were kept, and judging by those alone would have given a wrong picture.

Now that guessed limit is gone, and the program measures the finished row before it writes it. If it is too large after all, only the large part is left out, and the row says so. Everything else stays.

To undo the change, revert it.
