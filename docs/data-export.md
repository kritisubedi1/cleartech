# Research data export (CT-32)

How to get the pilot data out for analysis without any personal information.

## Run it

With the database running, save the export straight to the secure drive:

```bash
npm run export:research -- "/Volumes/SecureDrive/cleartech"
```

It writes two files:

| File                          | One row per                | Used for                     |
| ----------------------------- | -------------------------- | ---------------------------- |
| `criterion-scores-<date>.csv` | answer × criterion × rater | `analysis/agreement.py`      |
| `answers-<date>.csv`          | answer                     | totals, delivery, term check |

Before saving, the script checks both files for emails, audio file names and columns like
name, transcript or notes. If it finds anything it saves nothing and tells you what it found.
It also refuses to save inside the repo, so the data can't end up in git.

Then run the analysis on the export:

```bash
cd analysis
python agreement.py "/Volumes/SecureDrive/cleartech/criterion-scores-<date>.csv"
```

The same data is also available from the API with the admin token
(`/admin/export/criterion-scores.csv` and `/admin/export/answers.csv`), see `docs/api.md`.

## What is in it

- Participant code (P01, P02, ...), question, track and rubric version
- AI score per criterion and in total, with the model and prompt version
- Both human scores per criterion and in total. Graders are shown as `grader_1`, `grader_2`, ...
- Delivery metrics: pace, filler words, pauses, speaking time
- Term check: how many key terms were checked and which ones the transcript missed

## What is never in it

- Names, emails or MUN IDs (the login tables are never read)
- Audio or audio file names
- Transcripts, grader notes, grader comments and AI justifications. These are free text and
  could contain a name, so they stay in the database.
- Internal user ids for graders

Only answers that finished processing (`COMPLETE`) are included.

## Checked against the ethics plan

| Ethics plan                                  | Export                                                |
| -------------------------------------------- | ----------------------------------------------------- |
| Results stored under a participant code only | Yes, only participant codes                           |
| No names, emails or MUN IDs in research data | Yes, checked by the script and by tests               |
| Audio deleted, never shared                  | Yes, no audio or file names                           |
| Data kept on the approved secure drive       | Script saves outside the repo, to a folder you choose |
| Never in git                                 | Script refuses folders inside the repo                |

## Transcripts (separate, de-identified)

Transcripts stay out of the research export above. When a de-identified copy is needed (for the
supervisor or for quoting in the report), save it the same way:

```bash
npm run export:transcripts -- "/Volumes/SecureDrive/cleartech" --exclude P01,P02
```

It writes `transcripts-<date>.csv` and `transcripts-<date>.md` with the participant code, track,
question and transcript of every COMPLETE answer. It replaces emails, MUN student numbers, phone
numbers, links and "my name is ..." with `[email]`, `[student number]`, `[phone]`, `[link]` and
`[name]`, and prints any line like "I'm Sam" or "this is Sam" for a person to check. It also
refuses to save inside the repo.

Pattern matching can't catch every name or detail, so read the file once before sharing it.
