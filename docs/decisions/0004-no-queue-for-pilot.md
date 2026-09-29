
### 4. `docs/decisions/0004-no-queue-for-pilot.md`

I'd keep this because it explains why there is **no Redis/BullMQ** even though someone reviewing a NestJS asynchronous processing system might wonder about it.

```markdown id="r4bssq"
# Decision 4: No Separate Job Queue for the Initial Version

**Status:** Accepted  
**Date:** September 2026

## Context

After an answer is uploaded, ClearTech needs to perform several processing steps such as transcription, technical grading, and delivery analysis.

A separate job queue could be used for this processing, but it would introduce additional infrastructure.

The initial project is intended for a relatively small pilot rather than a large production workload.

## Decision

For the initial version, answer processing will run through the backend application without adding a separate queue system such as Redis and BullMQ.

The answer record keeps track of its processing status.

## Reason

This keeps the initial architecture simpler while the team develops and tests the main ClearTech workflow.

If testing later shows that the current approach is unreliable or insufficient, a job queue can be considered as a future improvement.