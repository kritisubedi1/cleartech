# Remote pilot sessions (shared link)

Use this only for participants who cannot come in person. The app still runs on the
operator's laptop, so every answer goes into the same database and uses the same API keys.
Nothing is installed on the participant's computer.

## Before the session (operator)

1. Install the tunnel tool once: `brew install cloudflared`
2. Terminal 1: `npm run dev:api`
3. Terminal 2: `npm run dev:web:share` (the page then calls the API through `/api`).
   It must say `Local: http://localhost:5173/`. If it picks 5174, an old copy is still
   running: stop it with `pkill -f vite` and start again. In-person sessions on
   `http://localhost:5173` work in this mode too.
4. Terminal 3: `cloudflared tunnel --url http://localhost:5173`
   It prints a link like `https://random-words.trycloudflare.com`.
5. Terminal 4: `caffeinate -dims` so the laptop does not sleep during the session.
6. Open the link yourself first and check the login page loads.

The link changes every time the tunnel restarts. Send it only to the participant, just
before the session. Stop the tunnel (Ctrl + C) as soon as the session ends.

## During the session

- Stay on a video call with the participant (camera on) for the whole session, so they
  answer without notes or other tools, the same as an in-person session.
- They use Chrome or Edge on a laptop, not Safari or a phone.
- They log in with their own MUN email; the code is emailed (and shown in the API terminal).
- Note in the private session log that the session was remote.

## Limits to report

Remote participants use their own microphone and room, so recording conditions vary more
than in person. Report how many sessions were remote.
