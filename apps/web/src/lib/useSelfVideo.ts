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

/** Records the camera plus the microphone, for the student to download if they want. */
export function useSelfRecording(camera: MediaStream | null) {
  const [recording, setRecording] = useState(false);
  const [video, setVideo] = useState<Blob | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const mic = useRef<MediaStream | null>(null);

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
      const both = new MediaStream([...camera.getVideoTracks(), ...m.getAudioTracks()]);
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
  }, [camera]);

  // the camera was turned off, so the recording ends there
  useEffect(() => {
    if (!camera) stop();
  }, [camera, stop]);

  // leaving the page stops everything
  useEffect(
    () => () => {
      if (recorder.current?.state === 'recording') recorder.current.stop();
      mic.current?.getTracks().forEach((t) => t.stop());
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
