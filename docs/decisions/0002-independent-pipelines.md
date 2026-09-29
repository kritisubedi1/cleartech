# 2. Content and delivery are separate modules, tables, and scores

Status: accepted, Sep 2026

**Context.** The research question depends on correctness being graded independently of delivery.
**Decision.** `content-grading/` and `delivery/` never import each other (architecture test). Results go to `content_grades` and `delivery_metrics` with no shared score column. Filler tokens are stripped before the transcript reaches the grading prompt. Only `pipeline/` knows both exist.
**Consequences.** Independence is verifiable by reading one test file. Any future "overall score" would have to be computed in the UI from two sources, which makes the blending visible.
