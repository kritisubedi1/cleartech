// Switches for features that stay off during the pilot, so every participant gets the same app.
// Turn one on by starting the web app with it set, e.g. VITE_CAMERA_MIRROR=on npm run dev:web

/** Optional camera preview while answering. Never recorded or uploaded by ClearTech. */
export const CAMERA_MIRROR = import.meta.env.VITE_CAMERA_MIRROR === 'on';
/** Practice "interview call": an AI interviewer asks the questions and one follow-up each. */
export const INTERVIEW_CALL = import.meta.env.VITE_INTERVIEW_CALL === 'on';
