---
title: Development Review Launch Observation
---
The optional `jobs.observeEmptyDevelopmentReview` setting (off by default) records whether a scheduled development review had an empty job roster. See `developmentReviewObservation` in the authenticated `GET /jobs/overseer-development/history`. A null `wouldSkip` means an incomplete roster; a null `actualUsage` means no attributed tokens yet. The review still launches as scheduled.
