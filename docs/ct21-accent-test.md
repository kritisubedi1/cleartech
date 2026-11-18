# CT-21: technical terms and accents

Checks how well transcription handles technical terms when different people say them.
All three team members read **the same script**, so the results can be compared.

## Steps (each team member)

1. Save Yixuan's `CT-21-reading-script.docx` as plain text: in Word, **File > Save As >
   Plain Text (.txt)**. Use the same `.txt` file for everyone.
2. Record yourself reading the script in a quiet room, at a normal interview pace. On a Mac,
   QuickTime Player > File > New Audio Recording works and saves an `.m4a` file.
   Keep the recording **outside the repo** (for example on the Desktop).
3. Run (about 2 minutes, uses 2 AssemblyAI jobs):

   ```
   npm run transcribe:check -- ~/Desktop/kriti.m4a ~/Desktop/ct21-script.txt "Speaker 1"
   ```

   Use "Speaker 1", "Speaker 2", "Speaker 3" as labels, not names.
4. The result is printed and saved in `analysis/out/ct21/` (not committed).
   Both AssemblyAI copies are deleted at the end.

## What it measures

The recording is transcribed twice: once **without** key terms and once **with** the
question-bank key terms. Each transcript is compared with the script:

- **Word error rate**: wrong, missing and extra words, divided by the words in the script.
  Fillers ("um", "uh") are ignored, and "O(1)" counts the same as "O of one".
- **Technical terms correct**: every key term from the question bank that appears in the
  script, and what the transcript had instead when it was wrong.

Note: in the app each answer only sends its own question's key terms plus the spoken
Big-O forms and data structure names. This test sends the key terms of all 30 questions,
so the "with key terms" run is a slightly broader version of what the app does.

## Results

| Speaker | WER without | WER with | Terms correct without | Terms correct with | Terms still wrong |
|---|---|---|---|---|---|
| Speaker 1 | | | | | |
| Speaker 2 | | | | | |
| Speaker 3 | | | | | |

Three speakers is a small sample, so report these as early findings, not a general result.
