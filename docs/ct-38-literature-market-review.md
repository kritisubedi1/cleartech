# CT-38 Literature and Market Review (Draft)

**Course deliverable:** ENGI 9837 (10%)  
**Due:** Oct 7 (Brightspace)  
**Supervisor review target:** Send draft to Dr. Wang by Oct 5

## Cover Page Information (for final submission)

- Title: **ClearTech Literature and Market Review**
- Team members:
  - Kriti Subedi — MUN ID: `<add>` — Email: `<add>`
  - Swapnali Subhash Kudale — MUN ID: `<add>` — Email: `<add>`
  - Yixuan Liu — MUN ID: `<add>` — Email: `<add>`
- Supervisor: **Dr. Jingrong Wang**

## Required Formatting

- Font: **11 pt**
- Line spacing: **1.5**
- Margins: **0.75 in**
- Maximum length: **5 pages** (excluding cover page if allowed by course instructions)

## 1) Market Review (competitor comparison)

| Product | Main scoring focus | Content vs delivery separation |
|---|---|---|
| InterviewCoach.AI | Interview answer quality, communication, confidence-style feedback | **Partial/Yes**: content quality and communication signals are reported, but final user-facing interpretation can still mix dimensions |
| Wellspoken | Speaking coaching (pace, fillers, structure, pronunciation/confidence) | **Yes**: strong delivery analytics; structure/conciseness handled as separate dimensions |
| Speakfect | Interview practice with AI feedback (clarity, confidence, pacing/fillers) | **Partial**: includes both dimensions, but separation appears less strict than ClearTech’s two-pipeline model |
| Articulate | Publicly marketed as speaking/presentation coaching | **Mostly delivery-focused** based on public positioning; content-rubric transparency is limited |
| AI Talk Coach | Publicly marketed as AI speaking coach | **Mostly delivery-focused** in available product messaging; technical rubric transparency is limited |

**Draft takeaway:** Existing tools often optimize communication fluency and confidence, but few clearly enforce a strict boundary where delivery metrics cannot reduce technical correctness.

## 2) Automated / AI Grading vs Human Graders

Key points to cover in the final paper:

1. AI grading can improve consistency and speed, but validity depends on rubric quality and prompt/model stability.
2. Human graders remain the reference standard for nuanced reasoning, especially for partial-credit edge cases.
3. Strong evaluation design compares:
   - Human grader vs human grader (baseline agreement)
   - AI vs each human grader
4. Agreement should be reported at both:
   - Criterion level (fine-grained correctness)
   - Total-score level (overall decision consistency)

This aligns with the project’s analysis pipeline in `analysis/agreement.py` and `analysis/README.md`.

## 3) Rubric-Based Assessment and Inter-Rater Agreement

Recommended points:

- Use analytic rubrics with explicit criteria and point levels.
- Calibrate graders before full grading to reduce drift.
- Report inter-rater agreement using multiple metrics (not only one):
  - Quadratic-weighted Cohen’s kappa
  - Exact-match rate
  - ICC(2,1) absolute agreement
  - Spearman correlation
  - Mean absolute difference
- Interpret AI-human agreement relative to human-human agreement (reference ceiling).

## 4) Speech-to-Text Accuracy: Technical Vocabulary and Accented Speech

Points to include:

1. Technical interview terms (algorithms, systems keywords, abbreviations) are frequent STT failure points.
2. Accent variation can lower transcription accuracy and may indirectly affect downstream grading.
3. Mitigations for ClearTech:
   - Domain-specific key-term support/boosting
   - Human term-audit workflow for missed keywords
   - Transparent limitation statement in evaluation results
4. Report per-term recognition trends, not only one overall error value.

## 5) Summary of the Gap ClearTech Fills

ClearTech’s project-level gap statement:

- **Strict separation of evaluation channels**: technical correctness and speaking delivery are computed independently.
- **Rubric-grounded technical scoring**: answer quality is tied to question-specific criteria instead of generic communication scoring.
- **Research-oriented validation**: compares AI grading against human grading with explicit agreement statistics.
- **Transparency for limitations**: acknowledges STT sensitivity to technical vocabulary and accented speech, with mitigation and reporting.

## 6) Writing Split and Submission Plan

Suggested split (1–2 sections per member):

- **Kriti:** Section 2 (AI vs human grading) + Section 5 (ClearTech gap framing)
- **Swapnali:** Section 1 (market review) + editing for formatting/flow
- **Yixuan:** Section 3 (rubric + agreement) + Section 4 (STT accuracy and limitations)

Integration workflow:

1. Each member drafts assigned sections.
2. One member combines and normalizes tone/format.
3. Team proofreading pass for page limit and citation consistency.
4. Send draft to Dr. Wang by **Oct 5**.
5. Incorporate feedback and submit on Brightspace by **Oct 7**.

## 7) Definition of Done Checklist

- [ ] Market review complete for all 5 tools
- [ ] Literature section on AI vs human grading complete
- [ ] Rubric/inter-rater section complete
- [ ] STT limitations section complete (technical terms + accented speech)
- [ ] ClearTech gap summary complete
- [ ] Formatting constraints applied (11 pt, 1.5 spacing, 0.75 in margins, cover page complete)
- [ ] Draft sent to Dr. Wang by Oct 5
- [ ] Final submission uploaded to Brightspace by Oct 7
