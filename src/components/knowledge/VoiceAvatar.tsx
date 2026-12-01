import { useEffect, useRef } from 'react';
import './voiceAvatar.css';

export type AvatarMood = 'idle' | 'connecting' | 'listening' | 'speaking' | 'ended';

/**
 * Friendly illustrated assistant: an original speech-bubble character. It is a
 * drawing, not a generated video. The mouth follows the real level of the
 * assistant's voice when the browser allows it; otherwise it uses a gentle loop.
 */
export default function VoiceAvatar({ mood, audio, size = 160, still = false }: {
  mood: AvatarMood; audio?: HTMLAudioElement | null; size?: number; still?: boolean;
}) {
  const mouth = useRef<SVGEllipseElement>(null);
  const root = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (still || mood !== 'speaking' || !audio) return undefined;
    let frame = 0;
    let context: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let samples: Uint8Array<ArrayBuffer> | null = null;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const stream = audio.srcObject;
      if (!analyser && Ctor && stream instanceof MediaStream && stream.getAudioTracks().length) {
        try {
          context = new Ctor();
          analyser = context.createAnalyser();
          analyser.fftSize = 256;
          // Not connected to the destination: the <audio> element already plays it.
          source = context.createMediaStreamSource(stream);
          source.connect(analyser);
          samples = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          root.current?.classList.add('voice-avatar--synced');
        } catch { analyser = null; }
      }
      if (!analyser || !samples || !mouth.current) return;
      analyser.getByteTimeDomainData(samples);
      let peak = 0;
      for (const value of samples) peak = Math.max(peak, Math.abs(value - 128));
      const open = Math.min(1, peak / 48);
      mouth.current.setAttribute('ry', (1.5 + open * 9).toFixed(1));
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      root.current?.classList.remove('voice-avatar--synced');
      mouth.current?.setAttribute('ry', '1.5');
      try { source?.disconnect(); void context?.close(); } catch { /* already closed */ }
    };
  }, [mood, audio, still]);

  return (
    <svg ref={root} viewBox="0 0 200 200" width={size} height={size} aria-hidden="true" focusable="false"
      className={`voice-avatar voice-avatar--${mood} ${still ? 'voice-avatar--still' : ''}`}>
      <ellipse className="voice-avatar__shadow" cx="100" cy="186" rx="46" ry="6" />
      <g className="voice-avatar__body">
        {/* Head: a soft speech bubble with a small tail. */}
        <path className="voice-avatar__head" d="M100 26c42 0 72 27 72 64s-30 64-72 64c-9 0-17-1-25-4l-27 17 7-29C40 146 28 120 28 90c0-37 30-64 72-64z" />
        <path className="voice-avatar__shine" d="M58 60c8-12 22-19 38-21" />
        <g className="voice-avatar__brows">
          <path d="M66 70q12-7 24 0" /><path d="M110 70q12-7 24 0" />
        </g>
        <g className="voice-avatar__eyes">
          <g className="voice-avatar__eye"><ellipse cx="78" cy="88" rx="9" ry="11" /><circle className="voice-avatar__glint" cx="81" cy="84" r="3" /></g>
          <g className="voice-avatar__eye"><ellipse cx="122" cy="88" rx="9" ry="11" /><circle className="voice-avatar__glint" cx="125" cy="84" r="3" /></g>
        </g>
        <g className="voice-avatar__closed"><path d="M69 90q9 8 18 0" /><path d="M113 90q9 8 18 0" /></g>
        <circle className="voice-avatar__cheek" cx="62" cy="108" r="8" />
        <circle className="voice-avatar__cheek" cx="138" cy="108" r="8" />
        <path className="voice-avatar__smile" d="M86 112q14 12 28 0" />
        <ellipse ref={mouth} className="voice-avatar__mouth" cx="100" cy="116" rx="9" ry="1.5" />
        <g className="voice-avatar__dots"><circle cx="150" cy="40" r="5" /><circle cx="166" cy="30" r="5" /><circle cx="182" cy="20" r="5" /></g>
      </g>
    </svg>
  );
}
