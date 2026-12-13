# A test for when hiding secrets in failure details goes wrong

When a local verification run fails, it keeps a private file describing what went wrong, including the end of a failed process's output. Before that text is kept, a shared scrubber hides anything that looks like a password or key. If the scrubber itself breaks, it is built to hide the whole piece of text rather than let it through.

The original #3739 had a test for that case, but the code that actually landed in #4669 had none. This change adds one. It makes the real scrubber break on purpose, only for made-up text, and checks that the step name, both output streams and the unhandled-error message are all replaced by the "withheld" marker, that none of the made-up text or the error's own wording leaks into the saved details, that the exit code and error count are still kept, and that everything works normally again afterwards. No production code changes.
