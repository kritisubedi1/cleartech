import { useEffect, useMemo, useRef, useState } from 'react';
import { Checkbox } from './ui/index.ts';

// video formats to try for a saved copy, in order. Safari only records mp4.
const VIDEO_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
];

const extension = (type: string) => (type.includes('mp4') ? 'mp4' : 'webm');

/**
 * A mirror for practising on camera, like a video interview. The picture only ever lives in this
 * browser tab: ClearTech never records or uploads it. If the student ticks "save a copy", their
 * own answer is recorded locally and offered as a download, and nothing else happens with it.
 */
export function CameraMirror({ recording, label }: { recording: boolean; label: string }) {
  const [on, setOn] = useState(false);
  const [keepCopy, setKeepCopy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [copy, setCopy] = useState<Blob | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const micStream = useRef<MediaStream | null>(null);

  // turn the camera on and off with the switch
  useEffect(() => {
    if (!on) return;
    let cancelled = false;
    let cam: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        cam = s;
        setProblem(null);
        setStream(s);
      })
      .catch(() => {
        if (!cancelled)
          setProblem(
            'We could not open your camera. Check that your browser is allowed to use it, or carry on without it.',
          );
      });
    return () => {
      cancelled = true;
      cam?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
  }, [on]);

  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);

  // record a private copy alongside the answer, only if the student asked for one
  useEffect(() => {
    if (!recording || !keepCopy || !stream) return;
    let stopped = false;
    void navigator.mediaDevices.getUserMedia({ audio: true }).then(
      (mic) => {
        if (stopped) {
          mic.getTracks().forEach((t) => t.stop());
          return;
        }
        micStream.current = mic;
        const both = new MediaStream([...stream.getVideoTracks(), ...mic.getAudioTracks()]);
        const type = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
        const rec = new MediaRecorder(both, type ? { mimeType: type } : undefined);
        const chunks: BlobPart[] = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          mic.getTracks().forEach((t) => t.stop());
          setCopy(new Blob(chunks, { type: rec.mimeType || type }));
        };
        rec.onstart = () => setCopy(null);
        rec.start();
        recorder.current = rec;
      },
      () => undefined,
    );
    return () => {
      stopped = true;
      if (recorder.current?.state === 'recording') recorder.current.stop();
      recorder.current = null;
    };
  }, [recording, keepCopy, stream]);

  // one download link per saved copy, freed when it changes
  const copyUrl = useMemo(() => (copy ? URL.createObjectURL(copy) : null), [copy]);
  useEffect(() => () => void (copyUrl && URL.revokeObjectURL(copyUrl)), [copyUrl]);

  return (
    <div className="cam">
      <Checkbox
        label="Practise on camera (only you see this)"
        checked={on}
        disabled={recording}
        onChange={(e) => {
          setOn(e.target.checked);
          if (!e.target.checked) {
            setKeepCopy(false);
            setCopy(null);
          }
        }}
      />
      {on && (
        <div className="cam-body">
          {problem ? (
            <p className="muted small">{problem}</p>
          ) : (
            <video
              ref={video}
              className={recording ? 'cam-view is-live' : 'cam-view'}
              autoPlay
              muted
              playsInline
              aria-label={`Camera preview, ${label}`}
            />
          )}
          <div className="cam-side">
            <p className="muted small">
              Look at the camera, not the screen, and sit up straight. Your video is never recorded
              or sent to ClearTech, and it does not change your score.
            </p>
            <Checkbox
              label="Let me save a copy of my answer to this device"
              checked={keepCopy}
              disabled={recording || !!problem}
              onChange={(e) => setKeepCopy(e.target.checked)}
            />
            {copyUrl && copy && (
              <a
                className="btn btn-secondary"
                href={copyUrl}
                download={`my-answer-${label.replace(/\W+/g, '-')}.${extension(copy.type)}`}
              >
                Download my video
              </a>
            )}
            {keepCopy && (
              <p className="muted small">
                The copy is only saved if you download it. On a shared computer, don't.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
