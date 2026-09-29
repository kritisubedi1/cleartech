# Rubric Guide

ClearTech uses question-specific rubrics for both automated technical grading and human grading.

Using the same rubric for both makes it possible to compare the grading results during our project evaluation.

## Question Files

Each question is stored as a YAML file inside the `question-bank` directory.

The general structure is:

```text
question-bank/
├── dsa/
├── complexity/
├── ood/
└── systems/
```

A template is available at:

```text
question-bank/_TEMPLATE.yaml
```

After adding or changing questions, run:

```bash
npm run bank:validate
```

This checks the question and rubric files for required fields and formatting problems.

## Question Bank Target

Our target is approximately 25-30 questions.

We currently plan to create about 7 questions for each of the four tracks, giving us approximately 28 questions.

The four tracks are:

- Data Structures and Algorithms
- Complexity Analysis
- Object-Oriented Design
- Systems Basics

Questions should include different difficulty levels.

Since ClearTech is designed for spoken technical interviews, questions should normally be answerable verbally within a few minutes and should not require writing code or drawing diagrams.

## Writing Rubric Criteria

Each rubric should contain clear criteria describing what technical ideas are expected in the answer.

### Keep Each Criterion Focused

A criterion should normally evaluate one main technical idea.

For example, the approach and time complexity can be separate criteria if both need to be evaluated independently.

### Make Criteria Suitable for Spoken Answers

The grader works from a transcript of the student's spoken answer.

Because of this, criteria should focus on information that can be identified from speech.

For example, a criterion should not depend on whether the student drew a diagram.

### Include Acceptable Phrasings

A technically correct idea can be explained in different ways.

Each criterion should include at least two acceptable examples when possible.

These examples help describe what the criterion means, but they should not be treated as the only possible correct wording.

A student who explains the same technical idea correctly using different words should still be able to receive credit.

### Include Common Misconceptions

When useful, a criterion should include common incorrect ideas.

This helps distinguish answers that sound related to the topic but are technically incorrect.

### Assign Points Based on Importance

More important technical concepts can receive more points than supporting details.

The total points for the criteria must match the rubric's maximum score.

### Partial Credit

Some criteria may allow partial credit.

ClearTech currently supports partial credit in increments of 0.5 points.

The rubric should make it clear when partial credit is appropriate.

## Technical Key Terms

Each question can include important technical terms that are likely to appear in a correct answer.

Examples could include terms such as:

```text
binary search
time complexity
inheritance
thread
hash table
```

These terms can be used to support transcription and later analysis of technical vocabulary.

## Reviewing a Rubric

Before a rubric is finalized, another team member should review it.

The reviewer should check:

- Is each criterion clear?
- Does each criterion evaluate one main idea?
- Can the criterion be evaluated from a spoken answer?
- Could differently worded but technically correct answers receive credit?
- Are the acceptable phrasing examples technically correct?
- Are the listed misconceptions actually incorrect?
- Does the reference answer cover the important concepts?
- Do the criterion points add up to the maximum score?
- Is the question appropriate for the assigned difficulty?

The team should discuss unclear criteria before using the rubric for project evaluation.

## Rubric Status

Rubrics can have different statuses while they are being developed.

For example:

```text
DRAFT
IN_REVIEW
LOCKED
RETIRED
```

A draft rubric can still be changed.

A rubric should only be marked as `LOCKED` after it has been reviewed and the team agrees that it is ready to use.

## Rubric Versions

If a locked rubric needs an important change later, a new rubric version should be created instead of silently changing the existing version.

For example:

```text
Version 1 - LOCKED
Version 2 - DRAFT
```

After the new version has been reviewed, it can become the current locked version.

Keeping rubric versions is important because an answer should remain connected to the rubric version that was used when it was evaluated.

## Team Question Allocation

The initial question-writing responsibilities are:

| Team Member | Main Question Areas |
|---|---|
| Kriti | Systems and some DSA questions |
| Swapnali | Object-Oriented Design and some Complexity questions |
| Yixuan | DSA and Complexity questions |

Team members will review questions written by another member before the rubrics are finalized.

The current planned allocation is:

| Author | Questions | Reviewer |
|---|---|---|
| Kriti | Systems × 7, DSA × 2 | Yixuan |
| Swapnali | OOD × 7, Complexity × 2 | Kriti |
| Yixuan | DSA × 5, Complexity × 5 | Swapnali |

This distribution may be adjusted as the question bank is developed.

## Human Grading

During the project evaluation, human graders will use the same rubric criteria used by the automated technical grader.

The current plan is for answers to be evaluated independently so that we can compare:

```text
Human grader vs. human grader

and

ClearTech vs. human grading
```

The exact human-grading procedure will be finalized with the project supervisor before pilot data collection begins.