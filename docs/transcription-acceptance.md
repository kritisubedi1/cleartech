# CT-09 real-provider acceptance

Status: **accepted**. Ten real recordings transcribed successfully with AssemblyAI,
and one real failed answer was recovered through the administrator retry endpoint.
Technical grading was simulated for every run below; no technical scores from these
runs should be reported as real grading results.

This is a processing check, not a measured accuracy result. CT-21 (#22) measures
vocabulary and accent accuracy separately. The term observations below are a first
signal for that work, not a substitute for it.

Automated tests use fake audio/providers and do not consume real transcription
credits. They do not replace the real recordings or the real recovery below.

## Preparation

1. Confirm the real-provider setup in issue #5, including a valid AssemblyAI account.
2. Obtain ten consented recordings with spoken English and technical terms. Include
   a few natural `um`/`uh` hesitations. Keep audio outside Git (e.g. `storage/`).
3. Apply the CT-09 migration and set the local `.env` configuration. Keep credentials
   private. With only an AssemblyAI key, set `USE_FAKE_PROVIDERS=true`,
   `USE_FAKE_TRANSCRIPTION=false`, and `USE_FAKE_GRADING=true`; restart the API.
   This tests actual transcription and transcript-derived delivery metrics while
   technical grading remains simulated. For both real services, set
   `USE_FAKE_PROVIDERS=false` and remove the overrides (both API keys required).
4. Record the Git commit, requested model and configuration used for the run.
   Do not present simulated technical scores as real grading results. Real
   technical grading is separate from CT-09 transcription acceptance.

## Run configuration

| Item               | Value                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------- |
| Recorded by        | Developer (team member), reading prepared answers aloud                                      |
| Dates              | R01 on 2026-10-14; R02–R10 and recovery on 2026-11-01                                        |
| Git commit         | R02–R10 and recovery: `e9e4b25` (main). R01: earlier CT-09 branch, commit not recorded       |
| Model              | `universal-3-5-pro` (default `ASSEMBLYAI_SPEECH_MODEL`)                                      |
| Providers          | `USE_FAKE_PROVIDERS=true`, `USE_FAKE_TRANSCRIPTION=false`, `USE_FAKE_GRADING=true`           |
| Timeouts / retries | Defaults (60 s request, 600 s overall, 3 retries, 3 s poll), except during the recovery demo |

## Results

Provider job IDs are truncated to the first 8 characters; the full IDs are in the
local development database (`transcripts.providerJobId`). "Words" is the number of
timed words saved. Every saved word had a start time, end time and confidence.

| Code | Question (slug)                       | Job ID     | Audio (s) | Words | Confidence | Fillers detected | Outcome  |
| ---- | ------------------------------------- | ---------- | --------- | ----- | ---------- | ---------------- | -------- |
| R01  | `complexity-binary-search`            | `3aa256fc` | 18        | 21    | 0.961      | 2                | COMPLETE |
| R02  | `dsa-bfs-vs-dfs`                      | `dbef4457` | 48        | 66    | 0.972      | 1                | COMPLETE |
| R03  | `dsa-array-vs-linked-list`            | `8c7636e1` | 41        | 76    | 0.957      | 0                | COMPLETE |
| R04  | `complexity-binary-search-time-space` | `af3886fb` | 42        | 70    | 0.947      | 1                | COMPLETE |
| R05  | `complexity-triangular-loop`          | `f1b9b890` | 50        | 88    | 0.926      | 0                | COMPLETE |
| R06  | `ood-liskov-substitution`             | `41ce5186` | 50        | 80    | 0.943      | 1                | COMPLETE |
| R07  | `ood-polymorphism`                    | `e8955120` | 38        | 76    | 0.951      | 1                | COMPLETE |
| R08  | `systems-process-vs-thread`           | `ae325171` | 33        | 57    | 0.942      | 0                | COMPLETE |
| R09  | `systems-virtual-memory-paging`       | `d3620ba9` | 47        | 56    | 0.930      | 0                | COMPLETE |
| R10  | `systems-context-switch`              | `4352929f` | 41        | 69    | 0.948      | 0                | COMPLETE |

**10 of 10 completed.** Each transcript was returned in about 4–5 seconds after
upload. After success, local audio was deleted and AssemblyAI's hosted copy was
deleted (`transcripts.providerDeletedAt` set) for all ten.

Not counted: a 2026-10-14 answer whose transcript came from the fake provider
(job ID `fake`), and three short extra recordings made on 2026-11-01 while setting
up the recovery demo (all COMPLETE).

### Transcript check

R02–R10 were read from prepared scripts, so each transcript was compared with its
script. The local audio was already deleted, so a difference may come from the
reading rather than the provider. Most technical terms were transcribed correctly,
for example breadth-first, backtracks, recursion, contiguous, "O of log n",
arithmetic series, setWidth/setHeight, polymorphism, override, address space,
program counter, process control block and timer interrupt.

Differences seen:

| Code     | Script                                | Transcript           | Note                                        |
| -------- | ------------------------------------- | -------------------- | ------------------------------------------- |
| R05      | "Theta of n squared"                  | "sum of the squared" | `Theta` is not in this question's key terms |
| R06      | "The Liskov Substitution Principle"   | "This principle"     | Already a key term, still missed            |
| R06      | "callers expect"                      | "the seller expects" |                                             |
| R03      | "walk from the head"                  | "work from the head" | Meaning changed slightly                    |
| R09      | "private address space"               | "private space"      |                                             |
| R08, R09 | plurals (registers, resources, pages) | singulars            | Minor                                       |

R01 ends with a single stray token `m`. It is probably a trailing hesitation, but the
audio is deleted so it cannot be checked.

Fillers: the scripts for R05, R09 and R10 included one `um` each in the part that
was read, but none was detected. R02, R04, R06 and R07 each had one `um` detected.
Scripted fillers may be pronounced differently from natural ones, so CT-21 should
check this with unscripted speech.

## Real recovery demonstration

Method: on the local development instance, `TRANSCRIPTION_TIMEOUT_MS` was
temporarily set low and the API restarted. A 5000 ms limit was not enough to fail,
because real jobs finished in about 4.5 seconds, so 3000 ms was used. After the
answer failed, the setting was removed and the API restarted before the retry.

| Step         | Result                                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Answer       | `ood-abstract-class-vs-interface`, 13 s recording                                                                          |
| Failure      | `FAILED`, `TRANSCRIPTION_TIMEOUT`; page showed "Transcription took too long. Your recording is saved, so press Try again." |
| Before retry | `GET /admin/answers/:id/status`: job `faa1d51f` saved, local audio kept until expiry, `canRetry: true`                     |
| Retry        | `POST /admin/answers/:id/retry` returned `202` and `UPLOADED`. The student Try again button was not used                   |
| After retry  | `COMPLETE` within about 3 seconds. Same job ID `faa1d51f` reused, so no second provider job was submitted                  |
| Transcript   | 18 timed words with confidence (0.912); text matched what was said                                                         |
| Cleanup      | Local audio deleted, AssemblyAI hosted copy deleted, `audioExpiresAt` cleared                                              |

To repeat it: temporarily lower the overall timeout below the provider's normal
completion time but above the time needed to upload and submit, so the job ID is
saved. Restore the timeout and restart the API before retrying. Use an answer that
has no newer attempt. A lost submission response needs provider-dashboard inspection
before retry to avoid an unintended duplicate job.

Use opaque recording codes, not names or email addresses, in any future runs.
