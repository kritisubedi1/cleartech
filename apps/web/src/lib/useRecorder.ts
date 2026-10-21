import { useCallback, useEffect, useRef, useState } from 'react';
import {
  classifyMicError,
  micSupportProblem,
  pickRecordingType,
  type MicProblem,
} from './microphone.ts';

/** Browser audio capture via MediaRecorder. Returns a Blob when stopped. */
export function useRecorder(maxSeconds: number) {
  const [state, setState] = useState<'idle' | 'recording' | 'stopped'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [problem, setProblem] = useState<MicProblem | null>(null);
  // true when the recording stopped because time ran out, not because the student pressed Stop
  const [timedOut, setTimedOut] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
    if (timer.current) window.clearInterval(timer.current);
  }, []);

  const start = useCallback(async () => {
    setProblem(null);
    setBlob(null);
    setTimedOut(false);
    const unsupported = micSupportProblem();
    if (unsupported) {
      setProblem(unsupported);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      setProblem(classifyMicError(err));
      return;
    }
    try {
      // Chrome and Firefox give webm, Safari gives mp4
      const type = pickRecordingType((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setBlob(new Blob(chunks, { type: rec.mimeType || type }));
        setState('stopped');
      };
      rec.start();
      recorder.current = rec;
      setElapsed(0);
      setState('recording');
      const startedAt = Date.now();
      timer.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - startedAt) / 1000);
        setElapsed(s);
        if (s >= maxSeconds) {
          setTimedOut(true);
          stop();
        }
      }, 250);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setProblem('unknown');
    }
  }, [maxSeconds, stop]);

  useEffect(() => stop, [stop]);

  const reset = useCallback(() => {
    setBlob(null);
    setElapsed(0);
    setTimedOut(false);
    setState('idle');
  }, []);

  return { state, elapsed, blob, problem, timedOut, start, stop, reset };
}
