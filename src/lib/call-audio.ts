/**
 * Streams this participant's own microphone to the host laptop for transcription, as raw
 * float32 PCM at 16 kHz in ~0.5 s chunks (the same format as the single-mic meeting).
 *
 * Unlike useAudioStream, it reuses the call's existing MediaStream (asking for the mic twice
 * can silence the first capture on phones) and resamples itself, because Safari ignores a
 * requested AudioContext sample rate.
 */
const TARGET_RATE = 16000;
const CHUNK = 8000; // 0.5 s at 16 kHz

export function startPcmUpload(opts: {
  ctx: AudioContext;
  stream: MediaStream;
  send: (pcm: ArrayBuffer) => Promise<void>;
  onLevel?: (level: number) => void;
}) {
  const { ctx, stream, send, onLevel } = opts;
  const src = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const ratio = ctx.sampleRate / TARGET_RATE;
  let native: number[] = [];
  let out: number[] = [];
  let busy = false;
  const queue: Float32Array[] = [];

  const pump = async () => {
    if (busy || !queue.length) return;
    busy = true;
    const total = queue.reduce((a, b) => a + b.length, 0);
    const all = new Float32Array(total);
    let o = 0;
    for (const q of queue.splice(0)) {
      all.set(q, o);
      o += q.length;
    }
    try {
      await send(all.buffer);
    } catch (e) {
      console.error(e);
    }
    busy = false;
    void pump();
  };

  proc.onaudioprocess = (e) => {
    const d = e.inputBuffer.getChannelData(0);
    let s = 0;
    for (let i = 0; i < d.length; i++) s += (d[i] ?? 0) * (d[i] ?? 0);
    onLevel?.(Math.min(1, Math.sqrt(s / d.length) * 9));
    for (let i = 0; i < d.length; i++) native.push(d[i] ?? 0);
    // downsample by averaging each window of `ratio` input samples (a simple low-pass)
    const n = Math.floor(native.length / ratio);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * ratio);
      const b = Math.max(a + 1, Math.floor((i + 1) * ratio));
      let sum = 0;
      for (let j = a; j < b; j++) sum += native[j] ?? 0;
      out.push(sum / (b - a));
    }
    native = native.slice(Math.floor(n * ratio));
    if (out.length >= CHUNK) {
      queue.push(Float32Array.from(out));
      out = [];
      void pump();
    }
  };
  // The processor must be connected to run; it writes nothing, so nothing is played back.
  src.connect(proc);
  proc.connect(ctx.destination);
  return () => {
    proc.disconnect();
    src.disconnect();
  };
}
