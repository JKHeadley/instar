# Credential sweep shares the server (stall fix), in plain words

The credential sweep that hides secrets in Echo's own logs and transcripts checked every one of about 65,000 files every 15 seconds without ever pausing, and re-read the start of about 7,500 transcripts each time to confirm they belong to this project. While it did that the server could not answer anything, so health checks missed for 10 to 25 seconds at a time. Now the sweep pauses for a moment every 20 milliseconds of work, and remembers which project a transcript belongs to after reading it once.

The sweep still checks the same files and hides the same secrets. Nothing is deleted and undoing the commit restores the old behaviour.
