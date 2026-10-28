# Accessibility and browser check (CT-26)

This is the accessibility and browser check we did before the pilot. It covers the student
pages and the grader pages.

## Automated check

I ran axe-core (WCAG 2.1 A and AA rules plus best practices) in Chrome with the fake
providers and a fake microphone. I went through the whole student flow: login, consent,
home, mic setup, a session (recording, submit, processing), report and summary. I also
checked the grader queue and the grading page.

Result: 0 violations on every page.

I also checked:

- **Keyboard only**: every page works with Tab, Shift+Tab and Enter. The focus ring is
  visible on every link and button. The skip link moves focus to the main content.
- **Zoom and small screens**: at 320px wide (same as 400% zoom) no page scrolls sideways.
  The summary tables scroll inside their own box, and that box can be reached with the
  keyboard.
- **Reduced motion**: animations are turned off when the computer asks for reduced motion.
- **Page titles**: each page sets its own title, for example "Check your microphone | ClearTech".

## What I fixed

1. On the session page, every question card had a "Start recording" button with the same
   name, so a screen reader user heard four identical buttons. The record, stop, submit,
   record again and view report buttons now include the question number, for example
   "Start recording, question 2". The visible text did not change.
2. When you moved to a new page, focus stayed where it was, so a screen reader did not start
   reading the new page. Focus now moves to the main content after each page change.

## Browser check

Do this on the team laptop before the pilot. Use the Docker setup (`docker compose up`) or
`npm run dev`. Tick each box and write the browser version.

| Step                                                      | Chrome | Firefox | Safari |
| --------------------------------------------------------- | ------ | ------- | ------ |
| Log in with a code                                        |        |         |        |
| Accept consent                                            |        |         |        |
| Mic setup: allow the mic, level bar moves                 |        |         |        |
| Mic setup: record the 5 second test and play it back      |        |         |        |
| Mic blocked: help text shows the steps for that browser   |        |         |        |
| Record an answer, play it back, submit                    |        |         |        |
| Answer finishes processing and the report opens           |        |         |        |
| Session summary shows all answers                         |        |         |        |
| Keyboard only: whole flow without the mouse               |        |         |        |
| VoiceOver (Cmd+F5): buttons read with the question number |        |         |        |
| Zoom to 200%: nothing cut off                             |        |         |        |
| Browser version                                           |        |         |        |

Notes:

- Safari records audio as mp4 and Chrome and Firefox record webm. The upload checks both,
  so if a Safari answer fails, note the error on the answer and tell Kriti.
- If a browser fails a step, the pilot uses Chrome or Edge only, as the pilot protocol says.
