// Everything about getting the microphone working, in one place.
// The setup page and the question recorder both use this, so students see the same help everywhere.

export type MicProblem = 'denied' | 'no-device' | 'busy' | 'insecure' | 'unsupported' | 'unknown';

export type Browser = 'chrome' | 'edge' | 'firefox' | 'safari' | 'other';

// set once the student has passed the mic check in this tab, so we don't ask on every topic
export const MIC_CHECKED_KEY = 'cleartech:mic-checked';

// the browser formats we try, in order. Safari only records mp4.
const RECORDING_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4'];

interface Env {
  isSecureContext: boolean;
  hasGetUserMedia: boolean;
  hasMediaRecorder: boolean;
}

function currentEnv(): Env {
  return {
    isSecureContext: window.isSecureContext,
    hasGetUserMedia: typeof navigator.mediaDevices?.getUserMedia === 'function',
    hasMediaRecorder: typeof window.MediaRecorder === 'function',
  };
}

/** A problem we can spot before asking for the mic, or null if the browser looks fine. */
export function micSupportProblem(env: Env = currentEnv()): MicProblem | null {
  // browsers hide the mic API on plain http pages (localhost is fine)
  if (!env.isSecureContext) return 'insecure';
  if (!env.hasGetUserMedia || !env.hasMediaRecorder) return 'unsupported';
  return null;
}

/** Turn the error from getUserMedia into something we can explain. */
export function classifyMicError(err: unknown): MicProblem {
  const name = err instanceof Error || err instanceof DOMException ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'no-device';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'busy';
    default:
      return 'unknown';
  }
}

export function detectBrowser(userAgent: string = navigator.userAgent): Browser {
  if (/Edg\//.test(userAgent)) return 'edge';
  if (/Firefox\//.test(userAgent)) return 'firefox';
  if (/Chrome\//.test(userAgent)) return 'chrome';
  if (/Safari\//.test(userAgent)) return 'safari';
  return 'other';
}

/** The first recording format this browser supports, or '' to let the browser pick. */
export function pickRecordingType(isSupported: (type: string) => boolean): string {
  return RECORDING_TYPES.find((t) => isSupported(t)) ?? '';
}

/** File extension for an uploaded recording, based on its type. */
export function recordingExtension(type: string): string {
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('mp4')) return 'm4a';
  return 'webm';
}

const SYSTEM_STEP =
  'Still blocked? Your computer may be blocking the browser. On a Mac, open System Settings > Privacy & Security > Microphone. On Windows, open Settings > Privacy & security > Microphone. Turn your browser on there, then restart the browser.';

const ALLOW_STEPS: Record<Browser, string[]> = {
  chrome: [
    'Click the icon on the left side of the address bar.',
    'Find Microphone and switch it to Allow.',
    'Reload the page and press Try again.',
  ],
  edge: [
    'Click the lock icon on the left side of the address bar.',
    'Find Microphone and choose Allow.',
    'Reload the page and press Try again.',
  ],
  firefox: [
    'Click the crossed-out microphone icon in the address bar.',
    'Clear the "Blocked" setting next to Use the Microphone.',
    'Reload the page and press Try again. Choose Allow when Firefox asks.',
  ],
  safari: [
    'In the menu bar, open Safari > Settings for This Website.',
    'Set Microphone to Allow.',
    'Reload the page and press Try again.',
  ],
  other: [
    "Open your browser's site settings for this page.",
    'Allow the microphone.',
    'Reload the page and press Try again.',
  ],
};

export interface MicHelpText {
  title: string;
  steps: string[];
}

/** What to tell the student, in plain words, for each problem. */
export function micHelp(problem: MicProblem, browser: Browser = detectBrowser()): MicHelpText {
  switch (problem) {
    case 'denied':
      return {
        title: 'Your browser is blocking the microphone',
        steps: [...ALLOW_STEPS[browser], SYSTEM_STEP],
      };
    case 'no-device':
      return {
        title: "We couldn't find a microphone",
        steps: [
          'Plug in your headset or microphone, or use a laptop with a built-in one.',
          "Check that it's selected as the input in your computer's sound settings.",
          'Press Try again.',
        ],
      };
    case 'busy':
      return {
        title: 'Another app is using your microphone',
        steps: [
          'Close Zoom, Teams, Discord or any other app or tab that might be using it.',
          'Press Try again.',
          "If it still doesn't work, restart your browser.",
        ],
      };
    case 'insecure':
      return {
        title: 'The microphone only works on a secure page',
        steps: [
          'Check that the address starts with https://.',
          'If you were sent a link that starts with http://, ask the research team for the correct one.',
        ],
      };
    case 'unsupported':
      return {
        title: "This browser can't record audio",
        steps: [
          'Use the latest Chrome, Edge, Firefox or Safari on a laptop or desktop computer.',
          'Open this page again in that browser.',
        ],
      };
    default:
      return {
        title: 'The microphone did not start',
        steps: [
          'Reload the page and press Try again.',
          'If that does not help, try a different browser, such as Chrome.',
          SYSTEM_STEP,
        ],
      };
  }
}
