# Analysis

This folder contains the scripts used to analyze grading agreement for the ClearTech project.

The main goal is to compare:

```text
Human grader vs. human grader

and

ClearTech technical grading vs. human grading
```

This analysis supports our research question about how closely ClearTech's rubric-based technical grading agrees with human grading.

## Setup

Create a Python virtual environment:

```bash
cd analysis
python -m venv .venv
source .venv/bin/activate
```

On Windows:

```bash
.venv\Scripts\activate
```

Install the required packages:

```bash
pip install -r requirements.txt
```

## Test With Demo Data

Before using project data, the analysis can be tested with synthetic data:

```bash
python agreement.py --demo
```

This is useful for checking that the analysis script runs correctly without using participant data.

## Export Grading Data

When the backend is running, criterion-level grading data can be exported from the admin endpoint.

For example:

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  http://localhost:3000/admin/export/criterion-scores.csv \
  -o data/criterion-scores.csv
```

The admin token should come from the local environment configuration and should not be committed to GitHub.

## Run the Analysis

After the data has been exported:

```bash
python agreement.py data/criterion-scores.csv
```

The script calculates agreement statistics from the grading results.

## Statistics

The current analysis includes several measures because agreement can be examined in different ways.

| Statistic | Level | Purpose |
|---|---|---|
| Quadratic-weighted Cohen's kappa | Criterion | Measures agreement on criterion scores while accounting for chance and the size of disagreements |
| Exact match rate | Criterion | Shows how often two grading results give exactly the same criterion score |
| ICC(2,1), absolute agreement | Total score | Measures agreement between total scores |
| Spearman correlation | Total score | Measures whether two sets of scores have a similar ranking |
| Mean absolute difference | Total score | Shows the average size of the difference between two scores |
| Bland-Altman analysis | Total score | Helps examine differences between two scoring methods |

## Human Grading Comparison

Human-to-human agreement should be calculated as part of the evaluation.

This gives us a reference point for interpreting the comparison between ClearTech's technical grading and human grading.

The analysis should therefore examine both:

```text
Human grader 1 ↔ Human grader 2

ClearTech ↔ Human grading
```

The final analysis method will follow the grading procedure agreed on for the project.

## Data Handling

Files placed in:

```text
analysis/data/
```

are excluded from Git.

Participant or research data should not be committed to the repository.

The final storage and handling procedure for pilot data should follow the research and ethics requirements confirmed for the project.