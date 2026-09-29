import { useCallback, useEffect, useRef, useState } from 'react';

/** Browser audio capture via MediaRecorder. Returns a Blob when stopped. */
export function useRecorder(maxSeconds: number) {
  const [state, setState] = useState<'idle' | 'recording' | 'stopped'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
    if (timer.current) window.clearInterval(timer.current);
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setBlob(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setBlob(new Blob(chunks, { type: mime }));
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
        if (s >= maxSeconds) stop();
      }, 250);
    } catch {
      setError('Microphone access was denied or is unavailable.');
    }
  }, [maxSeconds, stop]);

  useEffect(() => stop, [stop]);

  const reset = useCallback(() => {
    setBlob(null);
    setElapsed(0);
    setState('idle');
  }, []);

  return { state, elapsed, blob, error, start, stop, reset };
}
