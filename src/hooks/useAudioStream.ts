import { useRef, useState } from "react";
const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8765";

export function useAudioStream() {
  const ref = useRef<{ ctx: AudioContext; stream: MediaStream; proc: ScriptProcessorNode } | null>(null);
  const [level, setLevel] = useState(0);
  const [active, setActive] = useState(false);

  async function start(opts: { sessionId: string; onResult: (state: any) => void;
                               isPaused?: () => boolean; deviceId?: string; raw?: boolean }) {
    const raw = !!opts.raw; // true for BlackHole / loopback devices
    const audio: MediaTrackConstraints = { channelCount: 1, echoCancellation: !raw, noiseSuppression: !raw, autoGainControl: !raw };
    if (opts.deviceId) audio.deviceId = { exact: opts.deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    const ctx = new AudioContext({ sampleRate: 16000 });
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    let buf: Float32Array[] = [], n = 0, busy = false, queue: Float32Array[] = [];
    const pump = async () => {
      if (busy || !queue.length) return;
      busy = true;
      const len = queue.reduce((a, b) => a + b.length, 0), all = new Float32Array(len);
      let o = 0; for (const q of queue) { all.set(q, o); o += q.length; } queue = [];
      try {
        const r = await fetch(`${API_BASE}/api/session/${opts.sessionId}/audio`, {
          method: "POST", headers: { "X-Paused": opts.isPaused?.() ? "1" : "0" }, body: all.buffer });
        if (r.ok) opts.onResult(await r.json());
      } catch (e) { console.error(e); }
      busy = false; pump();
    };
    proc.onaudioprocess = (e) => {
      const d = new Float32Array(e.inputBuffer.getChannelData(0));
      buf.push(d); n += d.length;
      let s = 0; for (const v of d) s += v * v; setLevel(Math.min(1, Math.sqrt(s / d.length) * 9));
      if (n >= 8000) { const out = new Float32Array(n); let o = 0; for (const b of buf) { out.set(b, o); o += b.length; }
                       buf = []; n = 0; queue.push(out); pump(); }
    };
    src.connect(proc); proc.connect(ctx.destination);
    ref.current = { ctx, stream, proc }; setActive(true);
  }
  function stop() {
    const r = ref.current; if (!r) return;
    r.proc.disconnect(); r.stream.getTracks().forEach(t => t.stop()); r.ctx.close();
    ref.current = null; setActive(false); setLevel(0);
  }
  return { start, stop, level, active };
}
