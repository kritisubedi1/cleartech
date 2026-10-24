import { useEffect, useState } from 'react';

// a level above this counts as "we heard you" (normal speech is well above it, room hiss is below)
const HEARD_LEVEL = 0.15;

/** Live input level (0 to 1) for a mic stream, plus whether we have heard any real sound yet. */
export function useMicLevel(stream: MediaStream | null) {
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);

  useEffect(() => {
    if (!stream) return;
    const ctx = new AudioContext();
    // Safari can start the context paused
    void ctx.resume();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    let frame = 0;
    const tick = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += v * v;
      const rms = Math.sqrt(sum / samples.length);
      // speech is roughly 0.02 to 0.1 rms, so scale it up to fill the bar; round so we re-render less
      const next = Math.round(Math.min(1, rms * 8) * 20) / 20;
      setLevel(next);
      if (next >= HEARD_LEVEL) setHeard(true);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      void ctx.close();
    };
  }, [stream]);

  return { level: stream ? level : 0, heard: stream ? heard : false };
}
