# The server loads only the recent part of the job history

## What Changed

An agent with a long job history starts faster and needs less memory. Totals without a range now cover the last 14 days, and the answer says so.

## What to Tell Your User

Nothing to do. No run is deleted. Ask for a longer range to count older runs too.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 26 December 2026 on a copy of a real history, old code against new: the first read takes about a third of the time, and the loaded runs about a third of the memory. The first question about a job with few recent runs reads the older part once, which takes about as long as the first read did before; the answer is kept. The lists the server makes of its own runs were compared with the whole file for every job: no difference. New cases cover: only the recent part is loaded, also after the file was replaced; a small file is loaded whole; a question with a range gets all of it; the only run of a job from 40 days ago is found; the last five runs of a weekly job are filled up from the older part; paging and counting through more older runs than are kept; a run that began in the older part and ends now is one run; the clean-up at the start leaves the older part byte for byte as it was, also when another process writes at that moment; a failed look is not remembered as "never ran". One case asks the real server. Many old runs closed at once do not hide the recent ones. An older case that watches that all jobs share one read now counts at the place where every reader gets its rows; it passes with and without the change. Twelve cases fail without the change.
