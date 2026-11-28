import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Image,
  MessageCircle,
  Mic,
  Pause,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Video,
  Volume2,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAudioStream } from "@/hooks/useAudioStream";
import { errorText, mediaUrl, post } from "@/lib/oral-api";
import type { OralState, PracticeSet, Report } from "@/lib/oral-types";
import {
  Busy,
  EmptyState,
  ErrorNotice,
  PageHeading,
  PointBars,
  StatsStrip,
  useConnection,
  useLocalQuery,
} from "./shared";

export function PracticePage() {
  const { online } = useConnection();
  const sets = useLocalQuery<PracticeSet[]>("sets", "/api/sets");
  const [student, setStudent] = useState("");
  const [selected, setSelected] = useState<PracticeSet | null>(null);
  const [session, setSession] = useState<OralState | null>(null);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  async function begin(set: PracticeSet) {
    setPending(set.id);
    setError("");
    try {
      const state = await post<OralState>("/api/session", { set_id: set.id, student });
      setSelected(set);
      setSession(state);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending("");
    }
  }
  if (selected && session)
    return (
      <OralSession
        set={selected}
        initial={session}
        onBack={() => {
          setSelected(null);
          setSession(null);
        }}
      />
    );
  return (
    <>
      <PageHeading
        eyebrow="PSLE English · Oral practice"
        title="Find your voice."
        description="A new picture. A few good ideas. Your next step towards confident speaking."
        action={
          <Button asChild variant="outline" className="mt-3">
            <Link to="/teacher-sets">
              <Plus size={16} />
              Create a stimulus set
            </Link>
          </Button>
        }
      />
      <ErrorNotice message={error || (sets.error ? errorText(sets.error) : "")} />
      <div className="library-toolbar">
        <div>
          <h2 className="section-title">Your stimulus sets</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {online && sets.data
              ? `${sets.data.length} ${sets.data.length === 1 ? "set" : "sets"} ready to practise`
              : "A fresh starting point for every conversation"}
          </p>
        </div>
        <div className="name-field">
          <UserRound size={16} className="text-muted-foreground" />
          <label htmlFor="student">
            Your name <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id="student"
            placeholder="What should we call you?"
            value={student}
            onChange={(e) => setStudent(e.target.value)}
          />
        </div>
      </div>
      {online && sets.isPending ? (
        <div className="loading-block flex items-center justify-center">
          <Busy text="Getting your stimulus sets…" />
        </div>
      ) : sets.data?.length ? (
        <div className="set-grid">
          {sets.data.map((set) => (
            <Button
              variant="ghost"
              className="set-card"
              key={set.id}
              disabled={!!pending || !online}
              onClick={() => {
                void begin(set);
              }}
            >
              {set.poster_url || set.stimulus_kind === "picture" ? (
                <img
                  className="set-thumbnail"
                  src={mediaUrl(set.poster_url || set.stimulus_url)}
                  alt={set.stimulus_text || set.title}
                />
              ) : (
                <video
                  className="set-thumbnail"
                  src={mediaUrl(set.stimulus_url)}
                  preload="metadata"
                  muted
                />
              )}
              <div className="set-card-body">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {set.stimulus_kind === "video" ? <Video size={13} /> : <Image size={13} />}
                  {set.stimulus_kind === "video" ? "Video" : "Picture"}
                </span>
                <h2>{set.title}</h2>
                <div className="set-card-meta">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 size={14} />
                    {set.categories.length} points to cover
                  </span>
                  {pending === set.id ? (
                    <Busy text="Starting…" />
                  ) : (
                    <ArrowRight size={17} className="text-primary" />
                  )}
                </div>
              </div>
            </Button>
          ))}
        </div>
      ) : (
        <EmptyState
          title={
            online
              ? "Your first conversation starts here"
              : "Good conversations start with a picture."
          }
          action={
            <Button asChild>
              <Link to="/teacher-sets">
                <Plus size={16} />
                {online ? "Create your first set" : "Go to teacher sets"}
                <ArrowRight size={15} />
              </Link>
            </Button>
          }
        >
          {online
            ? "No stimulus sets yet. Add a picture or video and a few points to cover."
            : "Connect your local server to see your stimulus sets. Your pictures and practice stay with you."}
        </EmptyState>
      )}
      <div className="library-footer">
        <ShieldCheck size={14} />
        Your voice stays on your device. No cloud. No account needed.
      </div>
      <div className="practice-notes">
        <div className="practice-note">
          <span className="note-icon">
            <Image size={19} />
          </span>
          <div>
            <h3>Look a little closer</h3>
            <p>Take a moment to notice what’s happening.</p>
          </div>
        </div>
        <div className="practice-note">
          <span className="note-icon">
            <MessageCircle size={19} />
          </span>
          <div>
            <h3>Make it your own</h3>
            <p>Your ideas and experiences make a difference.</p>
          </div>
        </div>
        <div className="practice-note">
          <span className="note-icon">
            <Sparkles size={19} />
          </span>
          <div>
            <h3>Progress, not perfection</h3>
            <p>Every conversation is a chance to grow.</p>
          </div>
        </div>
      </div>
    </>
  );
}
function OralSession({
  set,
  initial,
  onBack,
}: {
  set: PracticeSet;
  initial: OralState;
  onBack: () => void;
}) {
  const navigate = useNavigate();
  const { status } = useConnection();
  const [state, setState] = useState(initial);
  const [bubble, setBubble] = useState(initial.opening ?? set.opening_question);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const isSpeaking = useRef(false);
  const audio = useAudioStream();
  const stopRef = useRef(audio.stop);
  stopRef.current = audio.stop;
  const eventKeys = useRef(new Set<string>());
  function speak(value: string) {
    setBubble(value);
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = "en-GB";
    utterance.rate = 0.95;
    isSpeaking.current = true;
    setSpeaking(true);
    utterance.onend = utterance.onerror = () => {
      isSpeaking.current = false;
      setSpeaking(false);
    };
    window.speechSynthesis.speak(utterance);
  }
  function accept(next: OralState) {
    setState(next);
    next.events.forEach((event, index) => {
      if (event.type !== "examiner") return;
      const key = `${next.stats.audio_seconds}:${next.stats.listener_calls}:${next.committed}:${index}:${event.text}`;
      if (eventKeys.current.has(key)) return;
      eventKeys.current.add(key);
      speak(event.text);
    });
  }
  useEffect(() => {
    speak(initial.opening ?? set.opening_question);
    return () => {
      stopRef.current();
      window.speechSynthesis?.cancel();
      isSpeaking.current = false;
    };
  }, []);
  async function toggleMic() {
    setError("");
    if (audio.active) {
      audio.stop();
      return;
    }
    try {
      await audio.start({
        sessionId: state.id,
        onResult: accept,
        isPaused: () => isSpeaking.current,
      });
    } catch (e) {
      setError(errorText(e));
    }
  }
  async function send() {
    if (!text.trim()) return;
    setBusy("text");
    setError("");
    try {
      accept(await post<OralState>(`/api/session/${state.id}/text`, { text }));
      setText("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  }
  async function ask() {
    setBusy("ask");
    setError("");
    try {
      accept(await post<OralState>(`/api/session/${state.id}/ask`));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  }
  async function finish() {
    audio.stop();
    window.speechSynthesis?.cancel();
    setBusy("end");
    setError("");
    try {
      const report = await post<Report>(`/api/session/${state.id}/end`);
      await navigate({ to: "/reports", search: { session: report.session_id } });
    } catch (e) {
      setError(errorText(e));
      setBusy("");
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="Your practice session"
        title={set.title}
        action={
          <Button variant="ghost" onClick={onBack} disabled={!!busy}>
            <ArrowLeft />
            Back to sets
          </Button>
        }
      />
      <ErrorNotice message={error} />
      <div className="session-layout">
        <div>
          <div className="panel p-5">
            {set.stimulus_kind === "video" ? (
              <video
                src={mediaUrl(set.stimulus_url)}
                {...(set.poster_url ? { poster: mediaUrl(set.poster_url) } : {})}
                className="stimulus-media"
                controls
                autoPlay
              />
            ) : (
              <img
                src={mediaUrl(set.stimulus_url)}
                alt={set.stimulus_text || set.title}
                className="stimulus-media"
              />
            )}
            <div className="examiner-bubble">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-primary">Your examiner</span>
                <Button
                  aria-label="Hear the examiner question again"
                  title="Hear question again"
                  variant="ghost"
                  size="icon"
                  onClick={() => speak(bubble)}
                >
                  <Volume2 className={speaking ? "animate-pulse" : ""} />
                </Button>
              </div>
              {bubble}
            </div>
          </div>
          <div className="mt-6">
            <h2 className="section-title">What you said</h2>
            <div className="my-4 min-h-24 text-base leading-relaxed">
              {state.committed ||
                (!state.partial && (
                  <span className="text-muted-foreground">Your words will appear here.</span>
                ))}
              <span className="ml-1 italic text-muted-foreground">{state.partial}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  void toggleMic();
                }}
                disabled={!!busy}
              >
                {audio.active ? <Pause /> : <Mic />}
                {audio.active ? "Pause" : "Start speaking"}
              </Button>
              <Button
                variant="outline"
                disabled={!!busy}
                onClick={() => {
                  void ask();
                }}
              >
                <MessageCircle />
                {busy === "ask" ? "Thinking…" : "Ask me a question"}
              </Button>
              <Button
                variant="secondary"
                disabled={!!busy}
                onClick={() => {
                  void finish();
                }}
              >
                {busy === "end" ? "Finishing…" : "Finish"}
                <CheckCircle2 />
              </Button>
            </div>
            <form
              className="mt-5 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <Input
                aria-label="No mic? Type a sentence"
                placeholder="No mic? Type a sentence"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send sentence"
                title="Send sentence"
                disabled={!text.trim() || !!busy}
              >
                <Send />
              </Button>
            </form>
          </div>
        </div>
        <aside className="panel p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="section-title">Points to cover</h2>
            <span className="text-sm font-bold text-success">
              {set.categories.filter((c) => state.covered[c.id]).length}/{set.categories.length}
            </span>
          </div>
          <PointBars
            categories={set.categories}
            scores={state.scores}
            covered={state.covered}
            threshold={status?.threshold ?? 0.6}
          />
          <StatsStrip stats={state.stats} />
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck size={14} />
            Listening locally. Learning at your pace.
          </div>
        </aside>
      </div>
    </>
  );
}
