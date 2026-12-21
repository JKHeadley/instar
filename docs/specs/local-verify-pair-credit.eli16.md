# Checking two changes together

A full check takes about nineteen minutes on our fastest computer. Before asking it to check two changes together, we need to know that a passing result will still describe the code we actually put into use.

The first change goes through the ordinary process. While it runs, the computer can predict how the code will look after that change lands. It can then check the next change against that prediction. The second result counts only after the first change lands and we independently confirm that the files the second change would put into use are exactly the files we checked. If a prediction goes wrong, the second change gets its own ordinary turn. An actual failure on an ordinary check still counts.

The trial can use three openings. We record each one before sending the second job, even if the computer then stops answering. Restarting the service cannot buy another try. A repair for a fault we already know about takes priority. Pausing the trial lets work already underway finish.

For each opening we will show whether both changes landed and how long they took. Two checks have to finish inside thirty-four minutes and thirty-two seconds to beat the earlier comparison. We pause while a missing time can still be recovered. The trial stops if a pair takes that long or longer, if we lose the timing record for good or if a safety check fails. We do not yet know whether running both together will save time.
