import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// The student's own camera during the interview call, and an optional recording of it.
// Both live only in this browser tab: nothing here is uploaded or saved by ClearTech.
// A recording is only kept if the student downloads it.

// formats to try, in order. Safari only records mp4.
const VIDEO_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
];

export const videoExtension = (type: string) => (type.includes('mp4') ? 'mp4' : 'webm');

/** The camera stream while `on` is true, or a problem to show instead. */
export function useCamera(on: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!on) return;
    let cancelled = false;
    let cam: MediaStream | null = null;
    if (!navigator.mediaDevices?.getUserMedia) return;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then(
      (s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        cam = s;
        setProblem(null);
        setStream(s);
      },
      () => {
        if (!cancelled)
          setProblem("We couldn't open your camera. You can still answer without it.");
      },
    );
    return () => {
      cancelled = true;
      cam?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
  }, [on]);

  const unsupported = typeof navigator !== 'undefined' && !navigator.mediaDevices?.getUserMedia;
  return {
    stream,
    problem:
      on && unsupported
        ? "This browser can't open a camera. You can still answer without it."
        : problem,
  };
}

/** What to draw in the recording right now. */
export interface CallScene {
  /** picture of the interviewer */
  interviewer: HTMLImageElement | null;
  /** same picture with the mouth open */
  talking: HTMLImageElement | null;
  name: string;
  /** what the interviewer is saying */
  caption: string;
}

const W = 1280;
const H = 720;

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  // long text: keep the last lines
  return lines.length > 3 ? ['…' + lines.slice(-3)[0], ...lines.slice(-2)] : lines;
}

/** One frame: interviewer, student in the corner, caption at the bottom. */
function drawFrame(ctx: CanvasRenderingContext2D, cam: HTMLVideoElement, scene: CallScene) {
  ctx.fillStyle = '#d9dfe9';
  ctx.fillRect(0, 0, W, H);
  // mouth moves while there's a caption
  const open = !!scene.caption && Math.floor(Date.now() / 180) % 2 === 0;
  const face = open && scene.talking ? scene.talking : scene.interviewer;
  if (face?.complete && face.naturalWidth) {
    // 4:3 picture, crop top and bottom
    const h = (W * 3) / 4;
    ctx.drawImage(face, 0, (H - h) / 2, W, h);
  }
  // student, bottom right
  const pw = 320;
  const ph = 240;
  const px = W - pw - 24;
  const py = H - ph - 24;
  ctx.fillStyle = '#1c2550';
  ctx.fillRect(px - 3, py - 3, pw + 6, ph + 6);
  if (cam.videoWidth) {
    const r = Math.max(pw / cam.videoWidth, ph / cam.videoHeight);
    const sw = pw / r;
    const sh = ph / r;
    ctx.save();
    // mirrored like a selfie
    ctx.translate(px + pw, py);
    ctx.scale(-1, 1);
    ctx.drawImage(cam, (cam.videoWidth - sw) / 2, (cam.videoHeight - sh) / 2, sw, sh, 0, 0, pw, ph);
    ctx.restore();
  }
  // name plate
  ctx.font = '600 22px system-ui, sans-serif';
  const label = `${scene.name}, AI interviewer`;
  ctx.fillStyle = 'rgba(17, 26, 58, 0.8)';
  ctx.fillRect(24, H - 64, ctx.measureText(label).width + 28, 40);
  ctx.fillStyle = '#fff';
  ctx.fillText(label, 38, H - 37);
  // caption
  if (scene.caption) {
    ctx.font = '500 26px system-ui, sans-serif';
    const lines = wrap(ctx, scene.caption, W - pw - 160);
    const boxW = W - pw - 100;
    const boxH = lines.length * 36 + 24;
    const bx = 40;
    const by = H - 84 - boxH;
    ctx.fillStyle = 'rgba(17, 26, 58, 0.85)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.fillStyle = '#fff';
    lines.forEach((l, n) => ctx.fillText(l, bx + 20, by + 38 + n * 36));
  }
}

/**
 * Records the call for the student to download. The interviewer's voice is the computer's own
 * speech, which a web page can't record, so their words go in as captions instead.
 */
export function useSelfRecording(camera: MediaStream | null, scene?: { current: CallScene }) {
  const [recording, setRecording] = useState(false);
  const [video, setVideo] = useState<Blob | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const stopDrawing = useRef<(() => void) | null>(null);

  // the recorder's onstop sets the state, once the last piece of video has arrived
  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
    recorder.current = null;
  }, []);

  const start = useCallback(async () => {
    if (!camera || recorder.current) return;
    if (typeof MediaRecorder === 'undefined') {
      setProblem("This browser can't record video.");
      return;
    }
    try {
      const m = await navigator.mediaDevices.getUserMedia({ audio: true });
      mic.current = m;
      let picture = camera.getVideoTracks();
      if (scene && typeof HTMLCanvasElement.prototype.captureStream === 'function') {
        // draw the call on a canvas and record that
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        const cam = document.createElement('video');
        cam.muted = true;
        cam.playsInline = true;
        cam.srcObject = camera;
        void cam.play().catch(() => undefined);
        if (ctx) {
          const timer = window.setInterval(() => drawFrame(ctx, cam, scene.current), 1000 / 24);
          stopDrawing.current = () => {
            window.clearInterval(timer);
            cam.srcObject = null;
          };
          picture = canvas.captureStream(24).getVideoTracks();
        }
      }
      const both = new MediaStream([...picture, ...m.getAudioTracks()]);
      const type = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
      const rec = new MediaRecorder(both, {
        ...(type ? { mimeType: type } : {}),
        videoBitsPerSecond: 1_000_000, // about 7 MB a minute, fine for a practice video
      });
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        stopDrawing.current?.();
        stopDrawing.current = null;
        m.getTracks().forEach((t) => t.stop());
        mic.current = null;
        setRecording(false);
        setVideo(new Blob(chunks, { type: rec.mimeType || type || 'video/webm' }));
      };
      rec.start(1000);
      recorder.current = rec;
      setVideo(null);
      setProblem(null);
      setRecording(true);
    } catch {
      setProblem("We couldn't start recording. Check that the microphone is allowed.");
    }
  }, [camera, scene]);

  // the camera was turned off, so the recording ends there
  useEffect(() => {
    if (!camera) stop();
  }, [camera, stop]);

  // leaving the page stops everything
  useEffect(
    () => () => {
      if (recorder.current?.state === 'recording') recorder.current.stop();
      mic.current?.getTracks().forEach((t) => t.stop());
      stopDrawing.current?.();
    },
    [],
  );

  const url = useMemo(() => (video ? URL.createObjectURL(video) : null), [video]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  return {
    recording,
    video,
    url,
    problem,
    start,
    stop,
    discard: () => setVideo(null),
    fileName: video
      ? `cleartech-interview-${new Date().toISOString().slice(0, 10)}.${videoExtension(video.type)}`
      : '',
  };
}
