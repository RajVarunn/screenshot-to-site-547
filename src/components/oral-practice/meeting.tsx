import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Check,
  Headphones,
  Keyboard,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  Square,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAudioStream } from "@/hooks/useAudioStream";
import {
  appendLane,
  clock,
  errorText,
  MEETING_THRESHOLD,
  post,
  qualifyingCount,
  replayLines,
} from "@/lib/oral-api";
import type { MeetingCategory, MeetingState, Preset, Report } from "@/lib/oral-types";
import {
  Busy,
  CategoryTag,
  categoryStyle,
  ErrorNotice,
  MomentCard,
  PageHeading,
  StatsStrip,
  useConnection,
  useLocalQuery,
} from "./shared";

type StartData = {
  state: MeetingState;
  categories: MeetingCategory[];
  mode: "audio" | "type" | "replay";
  title: string;
  deviceId: string;
  deviceLabel: string;
};
export function MeetingPage() {
  const { online } = useConnection();
  const navigate = useNavigate();
  const presets = useLocalQuery<Preset[]>("presets", "/api/meeting/presets");
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [live, setLive] = useState<StartData | null>(null);
  const initialized = useRef(false);
  useEffect(() => {
    if (presets.data && !initialized.current) {
      setSelected(presets.data.filter((p) => p.default).map((p) => p.id));
      initialized.current = true;
    }
  }, [presets.data]);
  async function findDevices() {
    setError("");
    setBusy("devices");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setDevices(
        (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput"),
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  }
  async function begin(mode: StartData["mode"]) {
    setBusy(mode);
    setError("");
    try {
      // Replay keeps the chosen categories and adds the two the sample script needs.
      const cats = mode === "replay" ? [...new Set([...selected, "followup"])] : selected;
      const customs = mode === "replay" ? [...new Set([...custom, "student privacy"])] : custom;
      const meetingTitle =
        title.trim() || (mode === "replay" ? "Oral practice pilot meeting" : "Untitled meeting");
      if (mode === "replay") {
        setSelected(cats);
        setCustom(customs);
      }
      const state = await post<MeetingState>("/api/meeting", {
        title: meetingTitle,
        categories: cats,
        custom: customs,
      });
      setLive({
        state,
        categories: state.categories ?? [],
        mode,
        title: meetingTitle,
        deviceId,
        deviceLabel: devices.find((d) => d.deviceId === deviceId)?.label ?? "",
      });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  }
  async function startCall() {
    setBusy("call");
    setError("");
    try {
      const call = await post<{ room: string; token: string }>("/api/call", {
        title: title.trim() || "Live call",
        categories: selected,
        custom,
      });
      await navigate({ to: "/call/$room", params: { room: call.room }, search: { t: call.token } });
    } catch (e) {
      setError(errorText(e));
      setBusy("");
    }
  }
  if (live) return <LiveMeeting data={live} />;
  return (
    <>
      <PageHeading
        eyebrow="Meeting listener"
        title="Be present. Catch what matters."
        description="A quiet listener for the decisions, ideas and next steps in your conversation."
      />
      <ErrorNotice message={error || (presets.error ? errorText(presets.error) : "")} />
      <div className="meeting-setup">
        <div className="panel editor">
          <div className="mb-7 flex items-center gap-3">
            <span className="note-icon">
              <Headphones size={21} />
            </span>
            <h2 className="section-title">A new meeting</h2>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="meeting-title">
              Meeting title
            </label>
            <Input
              id="meeting-title"
              value={title}
              placeholder="What’s the conversation about?"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="field">
            <h3 className="field-label">Listen for</h3>
            <div className="flex flex-wrap gap-2">
              {presets.isFetching && <Busy />}
              {presets.data?.map((p) => (
                <Button
                  key={p.id}
                  variant="ghost"
                  aria-pressed={selected.includes(p.id)}
                  className={`category-chip ${selected.includes(p.id) ? "is-selected" : ""}`}
                  style={categoryStyle(p.color)}
                  onClick={() =>
                    setSelected((prev) =>
                      prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                    )
                  }
                >
                  {selected.includes(p.id) && <Check size={13} />}
                  {p.label}
                </Button>
              ))}
              {custom.map((label, i) => (
                <Button
                  key={label}
                  variant="ghost"
                  className="category-chip is-selected"
                  title={`Remove ${label}`}
                  onClick={() => setCustom((prev) => prev.filter((_, j) => i !== j))}
                >
                  {label}
                  <Trash2 size={12} />
                </Button>
              ))}
              {!online && (
                <p className="text-sm text-muted-foreground">
                  Listener categories will appear when your server connects.
                </p>
              )}
            </div>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const value = newCategory.trim();
                if (value && !custom.includes(value)) setCustom((prev) => [...prev, value]);
                setNewCategory("");
              }}
            >
              <Input
                aria-label="Listen for a custom category"
                placeholder="Listen for…"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
              <Button
                variant="outline"
                type="submit"
                size="icon"
                aria-label="Add custom category"
                title="Add custom category"
                disabled={!newCategory.trim()}
              >
                <Plus />
              </Button>
            </form>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="audio-device">
              Audio input
            </label>
            <div className="flex flex-wrap gap-3">
              <select
                id="audio-device"
                className="min-w-0 flex-1 rounded-md border border-input bg-card px-3 py-2 text-sm"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
              >
                <option value="">Default microphone</option>
                {devices.map((device, i) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label || `Microphone ${i + 1}`}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                disabled={!!busy}
                onClick={() => {
                  void findDevices();
                }}
              >
                <Mic />
                {busy === "devices" ? "Finding…" : "Find devices"}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 border-t border-border pt-6">
            <Button
              disabled={!online || !!busy || (!selected.length && !custom.length)}
              onClick={() => {
                void begin("audio");
              }}
            >
              <Mic />
              {busy === "audio" ? "Starting…" : "Start listening"}
            </Button>
            <Button
              variant="outline"
              disabled={!online || !!busy || (!selected.length && !custom.length)}
              title="Video call with people on the same Wi-Fi; everyone's speech is transcribed with their name"
              onClick={() => {
                void startCall();
              }}
            >
              <Video />
              {busy === "call" ? "Starting…" : "Start live call"}
            </Button>
            <Button
              variant="outline"
              disabled={!online || !!busy}
              onClick={() => {
                void begin("replay");
              }}
            >
              <Play />
              {busy === "replay" ? "Starting…" : "Replay sample meeting"}
            </Button>
            <Button
              variant="ghost"
              disabled={!online || !!busy || (!selected.length && !custom.length)}
              onClick={() => {
                void begin("type");
              }}
            >
              <Keyboard />
              Type-in mode
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
function LiveMeeting({ data }: { data: StartData }) {
  const navigate = useNavigate();
  const [state, setState] = useState(data.state);
  const [lanes, setLanes] = useState<Record<string, number[]>>({});
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [ending, setEnding] = useState(false);
  const [sending, setSending] = useState(false);
  const [replaying, setReplaying] = useState(data.mode === "replay");
  const [replayProgress, setReplayProgress] = useState(0);
  const countRef = useRef(qualifyingCount(data.state.utterances));
  const running = useRef(true);
  const sendingRef = useRef(false);
  const replayRef = useRef(data.mode === "replay");
  const audio = useAudioStream();
  const audioRef = useRef(audio);
  audioRef.current = audio;
  // Keep the newest line in view as the conversation grows.
  const transcriptRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.utterances.length, state.partial]);
  function accept(next: MeetingState) {
    if (!running.current) return;
    const count = qualifyingCount(next.utterances);
    if (count > countRef.current)
      setLanes((prev) =>
        Object.fromEntries(
          data.categories.map((c) => [c.id, appendLane(prev[c.id] ?? [], next.scores[c.id] ?? 0)]),
        ),
      );
    countRef.current = count;
    setState(next);
  }
  const acceptRef = useRef(accept);
  acceptRef.current = accept;
  async function sendLine(line: string) {
    // A real line waits for an in-flight background refresh instead of being dropped.
    if (line)
      while (sendingRef.current && running.current) await new Promise((r) => setTimeout(r, 50));
    if (sendingRef.current || !running.current) return false;
    sendingRef.current = true;
    try {
      acceptRef.current(
        await post<MeetingState>(`/api/session/${data.state.id}/text`, { text: line }),
      );
      return true;
    } catch (e) {
      if (running.current) setError(errorText(e));
      return false;
    } finally {
      sendingRef.current = false;
    }
  }
  useEffect(() => {
    running.current = true;
    if (data.mode === "audio")
      void audioRef.current
        .start({
          sessionId: data.state.id,
          onResult: (next) => acceptRef.current(next),
          deviceId: data.deviceId,
          raw: /blackhole|loopback|aggregate/i.test(data.deviceLabel),
        })
        .catch((e) => setError(errorText(e)));
    return () => {
      running.current = false;
      replayRef.current = false;
      audioRef.current.stop();
    };
  }, []);
  useEffect(() => {
    if (audio.active || ending) return;
    const interval = window.setInterval(() => {
      if (!replayRef.current) void sendLine("");
    }, 1500);
    return () => clearInterval(interval);
  }, [audio.active, ending]);
  useEffect(() => {
    if (data.mode !== "replay") return;
    let timer: ReturnType<typeof setTimeout>;
    let index = 0;
    async function tick() {
      if (!running.current || !replayRef.current) return;
      const line = replayLines[index];
      if (line === undefined) {
        replayRef.current = false;
        setReplaying(false);
        return;
      }
      const sent = await sendLine(line);
      if (sent) {
        index++;
        setReplayProgress(index);
      }
      if (running.current && replayRef.current)
        timer = setTimeout(() => {
          void tick();
        }, 2500);
    }
    timer = setTimeout(() => {
      void tick();
    }, 2500);
    return () => clearTimeout(timer);
  }, []);
  async function toggleAudio() {
    setError("");
    if (audio.active) {
      audio.stop();
      return;
    }
    try {
      await audio.start({
        sessionId: state.id,
        onResult: accept,
        deviceId: data.deviceId,
        raw: /blackhole|loopback|aggregate/i.test(data.deviceLabel),
      });
    } catch (e) {
      setError(errorText(e));
    }
  }
  async function end() {
    setEnding(true);
    setError("");
    replayRef.current = false;
    setReplaying(false);
    audio.stop();
    running.current = false;
    try {
      while (sendingRef.current) await new Promise((resolve) => setTimeout(resolve, 50));
      const report = await post<Report>(`/api/session/${state.id}/end`);
      await navigate({ to: "/reports", search: { session: report.session_id } });
    } catch (e) {
      setError(errorText(e));
      running.current = true;
      setEnding(false);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="Meeting in progress"
        title={data.title}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={ending || replaying}
              onClick={() => {
                void toggleAudio();
              }}
            >
              {audio.active ? <Pause /> : <Mic />}
              {audio.active ? "Pause" : "Use microphone"}
            </Button>
            <Button
              disabled={ending}
              onClick={() => {
                void end();
              }}
            >
              <Square />
              {ending ? "Finishing minutes…" : "End meeting"}
            </Button>
          </div>
        }
      />
      <ErrorNotice message={error} />
      <div className="mb-6 flex items-center gap-4">
        {audio.active ? (
          <span className="rec-label">REC</span>
        ) : (
          <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <Keyboard size={15} />
            {replaying ? `Sample replay · ${replayProgress}/${replayLines.length}` : "Type-in mode"}
          </span>
        )}
        <div
          className="h-2 w-32 overflow-hidden rounded-full bg-secondary"
          role="meter"
          aria-label="Microphone level"
          aria-valuenow={Math.round(audio.level * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full bg-success" style={{ width: `${audio.level * 100}%` }} />
        </div>
        {replaying && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              replayRef.current = false;
              setReplaying(false);
            }}
          >
            <Pause />
            Stop replay
          </Button>
        )}
      </div>
      <section className="panel p-6">
        <div className="flex items-center justify-between">
          <h2 className="section-title">Listener lanes</h2>
          <span className="text-xs text-muted-foreground">
            Last 40 readings · threshold {Math.round(MEETING_THRESHOLD * 100)}%
          </span>
        </div>
        {data.categories.map((cat) => (
          <div className="lane" key={cat.id} style={categoryStyle(cat.color)}>
            <div>
              <CategoryTag label={cat.label} color={cat.color} />
              <p className="mt-1 text-xs text-muted-foreground">
                {Math.round((state.scores[cat.id] ?? 0) * 100)}%
              </p>
            </div>
            <div className="lane-chart" role="img" aria-label={`${cat.label} listener scores`}>
              {Array.from({ length: 40 }, (_, i) => {
                const score = (lanes[cat.id] ?? [])[i];
                return (
                  <div
                    key={i}
                    className="lane-bar"
                    style={{
                      height: `${Math.max(3, Math.min(1, score ?? 0) * 100)}%`,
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
      <div className="meeting-live-grid mt-7">
        <section>
          <h2 className="section-title">
            Transcript{" "}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {state.utterances.length} utterances
            </span>
          </h2>
          <div className="mt-4 max-h-96 overflow-y-auto" ref={transcriptRef}>
            {!state.utterances.length && (
              <p className="py-6 text-sm text-muted-foreground">
                The conversation will appear here.
              </p>
            )}
            {state.utterances.map((u) => (
              <div
                className="transcript-line"
                key={u.i}
                style={categoryStyle(
                  data.categories.find((c) => c.id === u.hits[0])?.color ?? "var(--border)",
                )}
              >
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">{clock(u.t)}</span>
                  {u.hits.map((id) => {
                    const cat = data.categories.find((c) => c.id === id);
                    return (
                      <CategoryTag
                        key={id}
                        label={cat?.label ?? id}
                        {...(cat ? { color: cat.color } : {})}
                      />
                    );
                  })}
                </div>
                <p className="text-sm">{u.text}</p>
              </div>
            ))}
            <p className="text-sm italic text-muted-foreground">{state.partial}</p>
          </div>
          <form
            className="mt-5 flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!text.trim()) return;
              setSending(true);
              const sent = await sendLine(text);
              if (sent) setText("");
              setSending(false);
            }}
          >
            <Input
              aria-label="Type a meeting line"
              placeholder="Add a line to the conversation…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={ending || replaying}
            />
            <Button
              type="submit"
              size="icon"
              title="Send meeting line"
              aria-label="Send meeting line"
              disabled={!text.trim() || sending || ending || replaying}
            >
              <Send />
            </Button>
          </form>
        </section>
        <aside>
          <h2 className="section-title">
            Moments{" "}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {state.moments.length} captured
            </span>
          </h2>
          <div className="max-h-[500px] overflow-y-auto">
            {state.moments.length ? (
              [...state.moments]
                .reverse()
                .map((moment) => <MomentCard key={moment.id} moment={moment} />)
            ) : (
              <div className="py-10 text-center">
                <Users className="mx-auto mb-3 text-muted-foreground" size={25} />
                <p className="text-sm text-muted-foreground">
                  The moments that matter will collect here.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
      <StatsStrip stats={state.stats} />
    </>
  );
}
