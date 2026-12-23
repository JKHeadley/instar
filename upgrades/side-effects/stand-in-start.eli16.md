# Test helpers that start without waiting in line

Many of our tests do not use the real program, for example the real browser or the real download tool. They write a tiny stand-in script that pretends to be it, and start that.

A Mac looks at every new program file the first time it is started, to see whether it is harmful. That takes about a fifth of a second. The Mac does this one file at a time, for everything running on it. When many tests write new stand-ins at once, they wait in line, sometimes for more than two seconds. Some tests allow only two seconds for an answer, so a good change could fail for no reason of its own.

A full test run starts about a thousand such scripts. More than half of them come from a few files.

With this change, those files no longer create a new program each time. There is one common script that the Mac has already looked at. Each stand-in is another name for that same script, and it simply reads its instructions from a text file next to it. For the test nothing is different: same name, same input, same answer.

No test was removed and none was made easier. Only tests change; nothing that is installed on anyone's machine is different. We do not claim that this waiting line caused any particular failed run. The main test machine will show how much time it saves, by the same count before and after. If it shows nothing, we stop here.

Undoing it is one step, because nothing is stored.
