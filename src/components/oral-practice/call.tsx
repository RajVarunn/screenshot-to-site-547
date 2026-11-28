import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Link2,
  Mic,
  MicOff,
  PhoneOff,
  ShieldCheck,
  Square,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  callApi,
  callPost,
  type CallInfo,
  type CallJoin,
  type CallPeer,
  type CallPoll,
  type CallState,
} from "@/lib/call-api";
import { startPcmUpload } from "@/lib/call-audio";
import { CallMesh } from "@/lib/call-mesh";
import { appendLane, clock, errorText, MEETING_THRESHOLD, qualifyingCount } from "@/lib/oral-api";
import type { Report } from "@/lib/oral-types";
import { Board } from "./board";
import { Presenter } from "./presenter";
import { Busy, CategoryTag, categoryStyle, ErrorNotice, MomentCard } from "./shared";

type Phase = "loading" | "lobby" | "joining" | "in" | "left" | "ended" | "invalid";

export function CallPage({ room, token }: { room: string; token: string }) {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("loading");
  const [info, setInfo] = useState<CallInfo | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [me, setMe] = useState<{ peer: string; name: string } | null>(null);
  const [peers, setPeers] = useState<CallPeer[]>([]);
  const [remote, setRemote] = useState<Record<string, MediaStream>>({});
  const [state, setState] = useState<CallState | null>(null);
  const [lanes, setLanes] = useState<Record<string, number[]>>({});
  const [level, setLevel] = useState(0);
  const [ending, setEnding] = useState(false);
  const [boardBig, setBoardBig] = useState(true);
  const live = useRef<{ stop: () => void } | null>(null);
  // the camera/mic request, so Join can wait for it if permission hasn't been answered yet
  const media = useRef<Promise<MediaStream | null> | null>(null);
  const countRef = useRef(0);
  const isHost = !!info?.join_url;

  // ---- lobby: room info + camera preview ----
  useEffect(() => {
    setName(localStorage.getItem("call-name") ?? "");
    callApi<CallInfo>(room, token, "info")
      .then((i) => {
        setInfo(i);
        setPhase(i.ended ? "ended" : "lobby");
      })
      .catch((e) => {
        setError(errorText(e));
        setPhase("invalid");
      });
    let stream: MediaStream | null = null;
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    const md = navigator.mediaDevices;
    media.current = !md
      ? Promise.resolve(null)
      : md
          .getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: "user" },
            audio,
          })
          // camera busy or missing: still join with the mic, so speech is transcribed
          .catch(() => md.getUserMedia({ audio }))
          .then((s) => {
            stream = s;
            setLocal(s);
            return s;
          })
          .catch(() => {
            setError(
              window.isSecureContext
                ? "Allow microphone access (and camera, if you like) so your speech can be transcribed."
                : "Camera and mic need a secure (https) link. Open the invite link exactly as shared.",
            );
            return null;
          });
    return () => {
      live.current?.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [room, token]);

  function accept(next: CallState) {
    const count = qualifyingCount(next.utterances);
    if (count > countRef.current)
      setLanes((prev) =>
        Object.fromEntries(
          next.categories.map((c) => [c.id, appendLane(prev[c.id] ?? [], next.scores[c.id] ?? 0)]),
        ),
      );
    countRef.current = count;
    setState(next);
  }

  // ---- join: start video links, mic upload and the poll loop ----
  async function join() {
    setError("");
    setPhase("joining");
    // created inside the click so phones allow audio processing
    const ctx = new AudioContext();
    void ctx.resume();
    try {
      // First visit: the browser may still be asking for camera/mic permission. Wait for the
      // answer instead of joining without a mic (which silently sent no speech).
      const stream = local ?? (await media.current) ?? null;
      if (!stream?.getAudioTracks().length)
        setError(
          "Your microphone isn't on, so your speech won't be transcribed. Check the browser's permission.",
        );
      localStorage.setItem("call-name", name);
      const j = await callPost<CallJoin>(room, token, "join", { name });
      setMe({ peer: j.peer, name: j.name });
      accept(j);
      const signal = async (to: string, type: string, data: unknown) => {
        await callPost(room, token, "signal", { from: j.peer, to, type, data });
      };
      const mesh = new CallMesh(j.peer, stream, signal, (id, remoteStream) =>
        setRemote((prev) => {
          const next = { ...prev };
          if (remoteStream) next[id] = remoteStream;
          else delete next[id];
          return next;
        }),
      );
      const stopAudio = stream?.getAudioTracks().length
        ? startPcmUpload({
            ctx,
            stream,
            onLevel: setLevel,
            send: async (pcm) => {
              await callApi(room, token, `audio?peer=${j.peer}`, { method: "POST", body: pcm });
            },
          })
        : () => {};
      let running = true;
      let since = 0;
      const loop = async () => {
        while (running) {
          try {
            const p = await callApi<CallPoll>(room, token, `poll?peer=${j.peer}&since=${since}`);
            since = p.seq;
            for (const m of p.messages) await mesh.handle(m);
            setPeers(p.peers);
            mesh.sync(p.peers.map((x) => x.id));
            accept(p.state);
            if (p.ended) {
              running = false;
              live.current?.stop();
              if (isHostRef.current && p.report_id)
                void navigate({ to: "/reports", search: { session: p.report_id } });
              else setPhase("ended");
              return;
            }
          } catch (e) {
            setError(errorText(e));
          }
          await new Promise((r) => setTimeout(r, 600));
        }
      };
      let stopped = false;
      live.current = {
        stop: () => {
          if (stopped) return; // ending can arrive from the button and the poll at once
          stopped = true;
          running = false;
          mesh.close();
          stopAudio();
          if (ctx.state !== "closed") void ctx.close();
        },
      };
      setPhase("in");
      void loop();
    } catch (e) {
      void ctx.close();
      setError(errorText(e));
      setPhase("lobby");
    }
  }
  const isHostRef = useRef(false);
  isHostRef.current = isHost;

  async function leave() {
    live.current?.stop();
    if (me) await callPost(room, token, "leave", { peer: me.peer }).catch(() => {});
    local?.getTracks().forEach((t) => t.stop());
    setPhase("left");
  }

  async function end() {
    setEnding(true);
    setError("");
    try {
      live.current?.stop();
      const report = await callPost<Report>(room, token, "end");
      local?.getTracks().forEach((t) => t.stop());
      await navigate({ to: "/reports", search: { session: report.session_id } });
    } catch (e) {
      setError(errorText(e));
      setEnding(false);
    }
  }

  function toggle(kind: "audio" | "video") {
    const tracks = kind === "audio" ? local?.getAudioTracks() : local?.getVideoTracks();
    const on = !(kind === "audio" ? micOn : camOn);
    tracks?.forEach((t) => (t.enabled = on));
    if (kind === "audio") setMicOn(on);
    else setCamOn(on);
  }

  // ---- screens ----
  if (phase === "loading") return <Busy text="Opening the call…" />;
  if (phase === "invalid")
    return (
      <Notice title="This call link isn't working">
        {error || "Ask the host to share the invite link again."}
      </Notice>
    );
  if (phase === "ended")
    return (
      <Notice title="The meeting has ended">
        Thanks for joining. The host has the meeting minutes on their laptop.
      </Notice>
    );
  if (phase === "left")
    return (
      <Notice title="You left the call">
        <Button className="mt-4" onClick={() => window.location.reload()}>
          Rejoin
        </Button>
      </Notice>
    );

  if (phase === "lobby" || phase === "joining")
    return (
      <div className="call-lobby">
        <div className="panel overflow-hidden">
          <Tile stream={local} name={name || "You"} self camOff={!camOn} />
        </div>
        <div className="panel p-7">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Live call
          </span>
          <h1 className="mt-2 text-2xl font-extrabold">{info?.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {info?.peers.length
              ? `${info.peers.map((p) => p.name).join(", ")} ${info.peers.length === 1 ? "is" : "are"} here.`
              : "You're the first one here."}
          </p>
          <ErrorNotice message={error} />
          <form
            className="mt-6 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) void join();
            }}
          >
            <label className="field-label" htmlFor="call-name">
              Your name (shown on the transcript)
            </label>
            <Input
              id="call-name"
              value={name}
              autoFocus
              placeholder="e.g. Priya"
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" disabled={!name.trim() || phase === "joining"}>
              <Users />
              {phase === "joining" ? "Joining…" : "Join call"}
            </Button>
          </form>
          <p className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck size={14} />
            Video goes directly between devices on this Wi-Fi. Speech is transcribed by ElevenLabs;
            the listener runs on the host's laptop.
          </p>
        </div>
      </div>
    );

  // ---- in the call ----
  const others = peers.filter((p) => p.id !== me?.peer);
  const speakingMe = peers.find((p) => p.id === me?.peer)?.speaking;
  const tiles = 1 + others.length;
  const gridTiles = tiles + (boardBig ? 0 : 1); // a shrunk board takes a normal tile slot
  return (
    <div className="call-layout">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="rec-label">LIVE</span>
          <h1 className="text-xl font-extrabold">{info?.title}</h1>
          <span className="text-xs text-muted-foreground">
            {tiles} {tiles === 1 ? "person" : "people"}
          </span>
        </div>
        <ErrorNotice message={error} />
        <div className={`call-grid n${Math.min(gridTiles, 4)}`}>
          <Tile
            stream={local}
            name={`${me?.name ?? "You"} (you)`}
            self
            camOff={!camOn}
            muted={!micOn}
            speaking={!!speakingMe}
          />
          {others.map((p) => (
            <Tile key={p.id} stream={remote[p.id] ?? null} name={p.name} speaking={p.speaking} />
          ))}
          {state && (
            <div className={`call-tile board-tile ${boardBig ? "big" : ""}`}>
              <Presenter
                moments={state.moments}
                recalls={state.recalls ?? []}
                categories={state.categories}
                expanded={boardBig}
                onToggle={() => setBoardBig((b) => !b)}
              />
            </div>
          )}
        </div>
        <div className="call-controls">
          <Button variant={micOn ? "outline" : "destructive"} onClick={() => toggle("audio")}>
            {micOn ? <Mic /> : <MicOff />}
            {micOn ? "Mute" : "Unmute"}
          </Button>
          <div className="h-2 w-20 overflow-hidden rounded-full bg-secondary" aria-hidden>
            <div className="h-full bg-success" style={{ width: `${micOn ? level * 100 : 0}%` }} />
          </div>
          <Button variant={camOn ? "outline" : "destructive"} onClick={() => toggle("video")}>
            {camOn ? <Video /> : <VideoOff />}
            {camOn ? "Stop video" : "Start video"}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              void leave();
            }}
          >
            <PhoneOff />
            Leave
          </Button>
          {isHost && (
            <Button
              disabled={ending}
              onClick={() => {
                void end();
              }}
            >
              <Square />
              {ending ? "Finishing minutes…" : "End meeting for everyone"}
            </Button>
          )}
        </div>
        {isHost && info?.join_url && <Invite url={info.join_url} />}
      </div>
      <aside className="call-side">{state && <SidePanel state={state} lanes={lanes} />}</aside>
    </div>
  );
}

function Tile({
  stream,
  name,
  self,
  camOff,
  muted,
  speaking,
}: {
  stream: MediaStream | null;
  name: string;
  self?: boolean;
  camOff?: boolean;
  muted?: boolean;
  speaking?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div className={`call-tile ${speaking ? "speaking" : ""}`}>
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={self}
        className={self ? "mirror" : ""}
        style={{ visibility: stream && !camOff ? "visible" : "hidden" }}
      />
      {(!stream || camOff) && (
        <div className="call-avatar">{name.trim().charAt(0).toUpperCase() || "?"}</div>
      )}
      <span className="call-name">
        {muted && <MicOff size={12} />}
        {name}
      </span>
    </div>
  );
}

function Invite({ url }: { url: string }) {
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    void QRCode.toDataURL(url, { margin: 1, width: 200 }).then(setQr);
  }, [url]);
  return (
    <div className="call-invite panel">
      {qr && <img src={qr} alt="QR code for the invite link" width={120} height={120} />}
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-2 text-sm font-extrabold">
          <Link2 size={15} />
          Invite people on this Wi-Fi
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Scan the code or send the link. Their browser will warn about the certificate once: choose{" "}
          <b>Advanced → Proceed</b> (it's your laptop's own certificate).
        </p>
        <div className="mt-3 flex gap-2">
          <Input readOnly value={url} className="font-mono text-xs" />
          <Button
            variant="outline"
            onClick={() => {
              void navigator.clipboard?.writeText(url).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function SidePanel({ state, lanes }: { state: CallState; lanes: Record<string, number[]> }) {
  const txRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (txRef.current) txRef.current.scrollTop = txRef.current.scrollHeight;
  }, [state.utterances.length]);
  return (
    <>
      <section className="panel p-4">
        <h2 className="section-title text-base">Listener</h2>
        {state.categories.map((c) => (
          <div className="call-lane" key={c.id} style={categoryStyle(c.color)}>
            <span className="truncate text-xs font-bold" style={{ color: c.color }}>
              {c.label}
            </span>
            <div className="lane-chart">
              {Array.from({ length: 24 }, (_, i) => {
                const all = lanes[c.id] ?? [];
                const score = all.slice(-24)[i];
                return (
                  <div
                    key={i}
                    className="lane-bar"
                    style={{
                      height: `${Math.max(4, Math.min(1, score ?? 0) * 100)}%`,
                      opacity: score !== undefined && score >= MEETING_THRESHOLD ? 1 : 0.15,
                    }}
                  />
                );
              })}
              <div className="lane-threshold" />
            </div>
          </div>
        ))}
      </section>
      {state.recalls?.length ? (
        <section className="panel p-4">
          <h2 className="section-title text-base">
            Answered from memory{" "}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              {state.recalls.length}
            </span>
          </h2>
          <div className="max-h-60 overflow-y-auto">
            {[...state.recalls].reverse().map((r) => (
              <RecallCard key={r.id} recall={r} />
            ))}
          </div>
        </section>
      ) : null}
      <section className="side-notes">
        <Board
          moments={state.moments}
          categories={state.categories}
          {...(state.talk ? { talk: state.talk } : {})}
          title="Notes so far"
          expanded
        />
      </section>
      <section className="panel p-4">
        <h2 className="section-title text-base">
          Moments{" "}
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {state.moments.length}
          </span>
        </h2>
        <div className="max-h-72 overflow-y-auto">
          {state.moments.length ? (
            [...state.moments].reverse().map((m) => <MomentCard key={m.id} moment={m} />)
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              Decisions, action items and more will appear here.
            </p>
          )}
        </div>
      </section>
      <section className="panel p-4">
        <h2 className="section-title text-base">Live transcript</h2>
        <div className="max-h-72 overflow-y-auto" ref={txRef}>
          {!state.utterances.length && (
            <p className="py-4 text-sm text-muted-foreground">Start talking…</p>
          )}
          {state.utterances.map((u) => (
            <div
              className="transcript-line"
              key={u.i}
              style={categoryStyle(
                state.categories.find((c) => c.id === u.hits[0])?.color ?? "var(--border)",
              )}
            >
              <div className="mb-1 flex flex-wrap items-center gap-2">
                {u.speaker && <b className="text-xs">{u.speaker}</b>}
                <span className="text-xs text-muted-foreground">{clock(u.t)}</span>
                {u.hits.map((id) => {
                  const c = state.categories.find((x) => x.id === id);
                  return (
                    <CategoryTag
                      key={id}
                      label={c?.label ?? id}
                      {...(c ? { color: c.color } : {})}
                    />
                  );
                })}
              </div>
              <p className="text-sm">{u.text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function RecallCard({ recall: r }: { recall: import("@/lib/oral-types").Recall }) {
  return (
    <article className="recall-card">
      <p className="text-xs text-muted-foreground">
        {r.asker ? `${r.asker} asked ` : ""}“{r.question}”
      </p>
      <p className="mt-1 text-sm font-bold">{r.answer}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {r.source.speaker ? `${r.source.speaker}, ` : ""}
        {clock(r.source.t)}: “{r.source.text}”
      </p>
    </article>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="panel mx-auto mt-10 max-w-lg p-8 text-center">
      <h1 className="text-xl font-extrabold">{title}</h1>
      <div className="mt-2 text-sm text-muted-foreground">{children}</div>
    </div>
  );
}
