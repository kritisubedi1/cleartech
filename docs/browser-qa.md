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

| Step                                            | Chrome 156 | Safari 18.6 |
| ----------------------------------------------- | ---------- | ----------- |
| Log in with a code                              | Pass       | Pass        |
| Mic setup: allow the mic                        | Pass       | Pass        |
| Record an answer, play it back, submit          | Pass       | Pass        |
| Answer finishes processing and the report opens | Pass       | Pass        |
| Keyboard only, focus ring visible               | Pass       | Pass        |
| Screen reader reads full button names           | Pass       | Pass        |

Tested on Oct 28, 2026 on a MacBook Air with the fake providers. Kriti ran the Chrome and
Safari steps by hand, including VoiceOver in Safari. The 320px width check is from the
automated run above in Chrome.

The pilot uses Chrome on the team laptop. Before the freeze (CT-29), check 200% zoom once
on the pilot laptop.

Notes:

- Safari records audio as mp4 and Chrome records webm. The upload checks both,
  so if a Safari answer fails, note the error on the answer and tell Kriti.
- If a browser fails a step, the pilot uses Chrome or Edge only, as the pilot protocol says.
