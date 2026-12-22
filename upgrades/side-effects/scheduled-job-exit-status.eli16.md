# Why a scheduled job could show success after it stopped

Seven scheduled jobs lost their connection and stopped with an error. Their history still said they succeeded. For example, a storage check looked complete even though the last useful report was older. Someone reading that history could reasonably assume there was nothing left to check.

Two parts of the program can notice that a job has ended. The backup check already records a failure when the program reports an error as it exits. The ordinary check had the same information but could mark the job complete first. Now both checks use the exit result for a scheduled job.

A brief connection problem can go away while the job is still running. If the program recovers and finishes successfully, its earlier error message does not turn that success into a failure. If the program ends with an error, the history can show the failure even when some of the work was done. Check what happened before repeating any action. Past entries stay as they were, and the way ordinary conversations end stays the same.
