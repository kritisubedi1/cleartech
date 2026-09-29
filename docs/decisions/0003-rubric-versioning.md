
### 3. `docs/decisions/0003-rubric-versioning.md`

```markdown id="us6v8s"
# Decision 3: Versioned Question Rubrics

**Status:** Accepted  
**Date:** September 2026

## Context

ClearTech uses question-specific rubrics for technical grading.

The same rubric criteria are intended to support both automated grading and human grading during project evaluation.

Because grading results may later be analyzed, we need to know which rubric version was used for each answer.

## Decision

Questions and rubrics are stored as YAML files in:

```text
question-bank/