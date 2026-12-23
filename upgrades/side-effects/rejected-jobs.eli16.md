# Why a scheduled job can disappear

A job that checks when a sign-in expires listed a file in a private folder as a requirement. The scheduler rejected that entry to protect the folder. It kept loading the other jobs. Anyone checking the schedule later could see the other jobs but had no way to tell whether this one had been deleted or rejected.

The scheduler already knows which entries failed its checks. It now keeps a short list from the most recent load of jobs.json. Each entry shows its position, counting from zero. It includes the job’s short name if the name has a safe format. One reason identifies invalid file requirements. A second covers other errors in the definition. The list leaves out the command, the file path and the text of the error.

A corrected entry leaves the list when the scheduler reloads it. A machine that has no result reports that the answer is unknown. When checking several machines, read each machine’s result separately. The same job can be valid on one and rejected on another. This report does not change the rules for running a job.
