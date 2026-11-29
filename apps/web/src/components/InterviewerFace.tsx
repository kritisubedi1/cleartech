import { useId } from 'react';
import type { InterviewerLook } from '../lib/interviewers.ts';

// A drawn interviewer for the call screen: head and shoulders in front of a softly blurred
// office, like a webcam. They blink now and then, breathe a little, and move their mouth while
// the browser is speaking. All motion is CSS, and it stops when the computer asks for reduced
// motion. These are made-up people, so nobody mistakes the AI for a real person.

export function InterviewerFace({
  look,
  speaking = false,
  scene = true,
  className,
}: {
  look: InterviewerLook;
  speaking?: boolean;
  /** false: just the person on a plain circle, for the small picker in the lobby */
  scene?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const classes = ['iv-face', speaking ? 'is-speaking' : '', className ?? ''].join(' ').trim();

  return (
    <svg
      className={classes}
      viewBox={scene ? '0 0 400 300' : '110 50 180 180'}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`wall-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#DCE2EC" />
          <stop offset="1" stopColor="#C3CCDA" />
        </linearGradient>
        <radialGradient id={`light-${id}`} cx="0.8" cy="0.2" r="0.7">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <filter id={`blur-${id}`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
        <linearGradient id={`shade-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.18" />
        </linearGradient>
      </defs>

      {scene ? (
        <g>
          <rect width="400" height="300" fill={`url(#wall-${id})`} />
          {/* the room behind them, out of focus like a real webcam */}
          <g filter={`url(#blur-${id})`}>
            <rect x="262" y="26" width="118" height="132" rx="4" fill="#F5F8FC" />
            <rect
              x="262"
              y="26"
              width="118"
              height="132"
              rx="4"
              fill="none"
              stroke="#AEB8C8"
              strokeWidth="6"
            />
            <line x1="321" y1="26" x2="321" y2="158" stroke="#AEB8C8" strokeWidth="4" />
            <rect x="14" y="88" width="112" height="7" fill="#9AA5B8" />
            <rect x="22" y="58" width="12" height="30" fill="#5E7AB8" />
            <rect x="36" y="64" width="10" height="24" fill="#C9894B" />
            <rect x="48" y="54" width="14" height="34" fill="#3E5A7A" />
            <rect x="64" y="66" width="9" height="22" fill="#B95C5C" />
            <rect x="86" y="70" width="26" height="18" rx="3" fill="#8DA36B" />
            <rect x="14" y="150" width="112" height="7" fill="#9AA5B8" />
            <rect x="24" y="122" width="16" height="28" fill="#6F6A9C" />
            <rect x="44" y="128" width="11" height="22" fill="#D2B163" />
            <path d="M342 300 L346 236 L374 236 L378 300 Z" fill="#B98A62" />
            <ellipse
              cx="350"
              cy="214"
              rx="12"
              ry="26"
              fill="#5E8C5A"
              transform="rotate(-24 350 214)"
            />
            <ellipse
              cx="368"
              cy="208"
              rx="12"
              ry="30"
              fill="#6E9E63"
              transform="rotate(14 368 208)"
            />
            <ellipse cx="360" cy="196" rx="10" ry="28" fill="#4F7D4E" />
          </g>
          <rect width="400" height="300" fill={`url(#light-${id})`} />
        </g>
      ) : (
        <circle cx="200" cy="140" r="90" fill="#DCE2EC" />
      )}

      <g className="iv-body">
        {look.hairStyle === 'long' && (
          <path
            d="M138 146 C132 86 166 62 200 62 C236 62 270 86 264 148 L270 226 C244 238 156 238 130 226 Z"
            fill={look.hair}
          />
        )}
        {/* shoulders and shirt */}
        <path d="M76 300 C80 238 134 214 200 214 C266 214 320 238 324 300 Z" fill={look.shirt} />
        <path
          d="M76 300 C80 238 134 214 200 214 C266 214 320 238 324 300 Z"
          fill={`url(#shade-${id})`}
        />
        <path d="M176 214 L200 252 L224 214 Z" fill="#EEF1F6" />
        <rect x="182" y="184" width="36" height="38" rx="12" fill={look.skin} />
        <rect x="182" y="184" width="36" height="22" rx="10" fill="#000" opacity="0.12" />

        <g className="iv-head">
          <ellipse cx="150" cy="146" rx="9" ry="14" fill={look.skin} />
          <ellipse cx="250" cy="146" rx="9" ry="14" fill={look.skin} />
          <ellipse cx="200" cy="140" rx="50" ry="60" fill={look.skin} />

          {look.hairStyle === 'short' && (
            <path
              d="M148 136 C144 92 170 70 202 70 C236 70 258 94 252 138 C248 116 234 102 214 100 C196 108 168 106 156 120 Z"
              fill={look.hair}
            />
          )}
          {look.hairStyle === 'long' && (
            <path
              d="M150 130 C152 92 180 74 204 76 C234 78 254 100 252 132 C236 108 214 100 196 104 C178 108 162 116 150 130 Z"
              fill={look.hair}
            />
          )}
          {look.hairStyle === 'curly' && (
            <g fill={look.hair}>
              <circle cx="160" cy="112" r="16" />
              <circle cx="176" cy="92" r="18" />
              <circle cx="200" cy="84" r="19" />
              <circle cx="224" cy="92" r="18" />
              <circle cx="240" cy="112" r="16" />
              <circle cx="152" cy="132" r="11" />
              <circle cx="248" cy="132" r="11" />
            </g>
          )}

          {/* brows */}
          <path
            d="M172 122 Q182 116 192 121"
            stroke={look.hair}
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M208 121 Q218 116 228 122"
            stroke={look.hair}
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
          />

          <g className="iv-eyes">
            <ellipse cx="182" cy="138" rx="5" ry="6.5" fill="#1E2433" />
            <ellipse cx="218" cy="138" rx="5" ry="6.5" fill="#1E2433" />
            <circle cx="184" cy="136" r="1.6" fill="#FFF" />
            <circle cx="220" cy="136" r="1.6" fill="#FFF" />
          </g>

          {look.glasses && (
            <g fill="none" stroke="#2A2F3A" strokeWidth="3">
              <rect x="166" y="126" width="31" height="24" rx="9" />
              <rect x="203" y="126" width="31" height="24" rx="9" />
              <path d="M197 136 Q200 133 203 136" />
            </g>
          )}

          <path
            d="M200 146 Q195 160 203 163"
            stroke="#000"
            strokeOpacity="0.25"
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          <ellipse cx="170" cy="160" rx="9" ry="5" fill="#E07A6A" opacity="0.18" />
          <ellipse cx="230" cy="160" rx="9" ry="5" fill="#E07A6A" opacity="0.18" />

          {/* the mouth: a calm smile, or an open mouth that moves while they talk */}
          <path
            className="iv-smile"
            d="M186 177 Q200 187 214 177"
            stroke="#7A3B2E"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
          <g className="iv-talk">
            <ellipse cx="200" cy="180" rx="11" ry="7" fill="#5E2420" />
            <ellipse cx="200" cy="184" rx="6" ry="2.5" fill="#C9605A" />
          </g>
        </g>
      </g>
    </svg>
  );
}
