# CT-09 real-provider acceptance

Status: **one real transcription manually confirmed; full acceptance pending**.
During local testing, the developer confirmed that the displayed transcript for
the binary-search question matched their spoken recording. The report also showed
technical terms and filler words. Technical grading was still simulated.

This is a manual smoke-test observation, not a completed ten-recording evaluation
or a measured accuracy result. Provider job ID and stored word timings/confidence
have not been independently checked for this recording. A trailing single-letter
token in the displayed transcript still needs checking against the audio.

Automated tests use fake audio/providers and do not consume real transcription
credits. The last verified run passed 115 backend tests and 16 database integration
tests. These do not replace the remaining real recordings or real failure/retry
demonstration. A draft PR may be reviewed now; it should reference #10 without
claiming that its acceptance criteria have all been met.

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

## Record results (do not fill these with simulated outcomes)

| Recording code | Question | Provider job ID | Real words verified | Word timings / confidence saved | Fillers checked | Outcome |
| -------------- | -------- | --------------- | ------------------- | ------------------------------- | --------------- | ------- |
| R01 | Binary search | Pending verification | Manually confirmed by developer | Pending verification | `um` visible in report | Real transcription smoke test passed; detailed audit pending |
| R02            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |
| R03            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |
| R04            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |
| R05            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |
| R06            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |
| R07            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |
| R08            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |
| R09            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |
| R10            | Pending  | Pending         | Pending             | Pending                         | Pending         | Pending |

Use opaque recording codes, not names or email addresses. Keep raw results and
provider IDs in the approved private location if they should not be in the repo;
the committed report can summarize counts and refer to that evidence.

## Real recovery demonstration

On the local development instance only, temporarily use a short overall timeout to
cause a real job to reach FAILED. Restore the normal timeout and restart the API.
With the admin bearer token, inspect `GET /admin/answers/<id>/status`, then call
`POST /admin/answers/<id>/retry` and poll status again. Use an answer that has no
newer attempt. A saved job ID should be reused; a lost submission response needs
provider-dashboard inspection before retry to avoid an unintended duplicate job.

Record the answer code, failure category, whether the same job ID was reused, and
the final result. Verify the transcript contains actual spoken words and the stored
timestamps/confidence are present. Check local audio deletion after success.

Acceptance requires ten real successful transcriptions plus a failed answer
recovered through the administrator endpoint. CT-21 (#22) measures vocabulary and
accent accuracy separately; successful processing alone does not establish accuracy.
