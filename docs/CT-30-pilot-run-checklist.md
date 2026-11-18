# CT-30: Run pilot sessions — checklist

Swapnali owns recruitment / logistics; the whole team facilitates. This is the operational checklist for issue #30. Follow `docs/pilot-protocol.md` for the spoken script and failure handling.

## Before a session day

- [ ] Team agrees which **pilot tag** to run (latest `v1.0.x-pilot` on GitHub)
- [ ] Pilot machine / laptop: Docker running, DB up, migrations applied, bank seeded
- [ ] `.env`: real providers, `ALLOW_UNLOCKED_RUBRICS=false`, `DELETE_AUDIO_AFTER_TRANSCRIPTION=true`, `DELETE_PROVIDER_TRANSCRIPTS=true`, `GRADER_PROMPT_VERSION=v2` (or current frozen version)
- [ ] API starts with `transcription: AssemblyAI, grading: Claude`
- [ ] Web reachable (localhost or tunnel link from team setup)
- [ ] Offline schedule filled (names **not** in git); tracks pre-assigned
- [ ] Facilitator + operator roles assigned
- [ ] `docs/pilot-problem-log.md` open for the operator to update

### Suggested commands (pilot laptop)

```bash
git fetch --tags
git checkout v1.0.4-pilot   # or the tag the team froze on
npm run db:up
npm run db:migrate -w @cleartech/api
npm run db:seed -w @cleartech/api
npm run dev:api
npm run dev:web
```

## During each session

- [ ] Facilitator follows the protocol script (welcome → consent → track → questions → close)
- [ ] Operator watches API/web; login codes from email or API terminal backup
- [ ] Target about **4 questions** per participant
- [ ] On `FAILED`: student uses **Try again** first; log the outcome
- [ ] Write problems only with **participant codes** in `docs/pilot-problem-log.md`
- [ ] Name ↔ code mapping stays in the **offline** schedule only

## After each session

- [ ] Confirm how many answers reached `COMPLETE`
- [ ] Update running totals in the problem log
- [ ] If participant withdrew and asked for deletion: `npm run privacy:delete-participant` (preview, then `--yes`)

## Done when

- [ ] ≥ **30** COMPLETE answers collected
- [ ] Problem log filled enough for the final report
- [ ] Issue #30 can be closed
