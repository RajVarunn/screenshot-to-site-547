import {
  createContext,
  useContext,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  AudioLines,
  BookOpen,
  Check,
  Circle,
  CircleCheck,
  Cpu,
  FileText,
  Headphones,
  LoaderCircle,
  Mic,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, clock } from "@/lib/oral-api";
import type { Category, Stats, Status } from "@/lib/oral-types";

const ConnectionContext = createContext<{
  online: boolean;
  status: Status | undefined;
  checking: boolean;
  retry: () => void;
}>({ online: false, status: undefined, checking: true, retry: () => {} });
export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const query = useQuery({
    queryKey: ["status"],
    queryFn: () => api<Status>("/api/status"),
    enabled: mounted,
    retry: false,
    refetchInterval: 15000,
  });
  return (
    <ConnectionContext.Provider
      value={{
        online: !!query.data && !query.isError,
        status: query.data,
        checking: query.isFetching || !mounted,
        retry: () => {
          void query.refetch();
        },
      }}
    >
      {children}
    </ConnectionContext.Provider>
  );
}
export const useConnection = () => useContext(ConnectionContext);
export function useLocalQuery<T>(key: string, path: string) {
  const { online } = useConnection();
  return useQuery({ queryKey: [key], queryFn: () => api<T>(path), enabled: online, retry: false });
}
export function AppHeader() {
  const { status, online, checking } = useConnection();
  // The offline build pre-renders one shell for "/", so the active tab is baked in as "Practise".
  // Re-mount the nav after hydration so it reflects the real route.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  // In a live call (often a friend's phone) the other tabs aren't available, so hide them.
  const inCall = useRouterState({ select: (s) => s.location.pathname.startsWith("/call/") });
  return (
    <header className="app-header">
      <div className="header-inner">
        <Link to="/" className="brand">
          <span className="brand-icon">
            <AudioLines size={24} strokeWidth={2.3} />
          </span>
          Oral Practice
        </Link>
        <nav
          className="main-nav"
          aria-label="Main navigation"
          key={hydrated ? "client" : "shell"}
          hidden={hydrated && inCall}
        >
          <Link to="/" activeOptions={{ exact: true }} className="nav-link">
            <Mic size={16} />
            Practise
          </Link>
          <Link to="/teacher-sets" className="nav-link">
            <BookOpen size={16} />
            Teacher sets
          </Link>
          <Link to="/meeting" className="nav-link">
            <Users size={16} />
            Meeting
          </Link>
          <Link to="/reports" className="nav-link">
            <FileText size={16} />
            Reports
          </Link>
        </nav>
        <div className="header-status" aria-live="polite">
          <span className={`status-pill ${online ? "online" : ""}`}>
            <span className="status-dot" />
            {online ? "Local server" : checking ? "Connecting" : "Server offline"}
          </span>
          {online && status ? (
            <>
              <span className="status-pill model-status">
                <Cpu size={12} />
                {status.llm ? status.llm_model : "LLM off"}
              </span>
              <span className="status-pill model-status">{status.device.toUpperCase()}</span>
              {status.speech && (
                <span
                  className={`status-pill model-status ${status.speech.error ? "speech-error" : ""}`}
                  title={status.speech.error ?? `Voice: ${status.speech.voice ?? "auto"}`}
                >
                  {status.speech.error ? "⚠ ElevenLabs" : "ElevenLabs"}
                </span>
              )}
            </>
          ) : (
            <span className="status-pill model-status">
              <ShieldCheck size={12} />
              Listener runs locally
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
export function AppFooter() {
  return (
    <footer className="app-footer">
      <span>
        Oral Practice <span className="mx-2">·</span> A little practice. A little more confidence.
      </span>
      <span className="flex items-center gap-1.5">
        <ShieldCheck size={13} />
        Listener on this laptop · speech by ElevenLabs
      </span>
    </footer>
  );
}
export function ServerBanner() {
  const { online, checking, retry, status } = useConnection();
  if (online && status?.speech?.error)
    return (
      <div className="server-banner" role="status">
        <Unplug size={18} className="shrink-0 text-warning" />
        <div>
          <strong>Speech isn't working: {status.speech.error}.</strong>
          <span className="ml-2 text-muted-foreground">
            Add your key to <code>app/.env</code> as <code>ELEVENLABS_API_KEY=…</code> and restart
            the server.
          </span>
        </div>
      </div>
    );
  if (online) return null;
  return (
    <div className="server-banner" role="status">
      <Unplug size={18} className="shrink-0 text-warning" />
      <div>
        <strong>
          {checking ? "Connecting to your local server…" : "Your practice space is ready."}
        </strong>
        <span className="ml-2 text-muted-foreground">
          Start the local server: <code>python3 server.py</code>
        </span>
      </div>
      <Button
        className="banner-action"
        variant="ghost"
        size="sm"
        disabled={checking}
        onClick={retry}
      >
        <RefreshCw size={13} className={checking ? "animate-spin" : ""} />
        Try again
      </Button>
    </div>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          {eyebrow}
        </span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function EmptyArt({ mode = "practice" }: { mode?: "practice" | "reports" | "meeting" }) {
  const Icon = mode === "reports" ? FileText : mode === "meeting" ? Headphones : Mic;
  return (
    <div className="empty-art" aria-hidden="true">
      <svg viewBox="0 0 160 140" className="h-full w-full">
        <rect
          x="24"
          y="21"
          width="89"
          height="104"
          rx="7"
          fill="var(--secondary)"
          transform="rotate(-9 68 70)"
        />
        <rect
          x="38"
          y="14"
          width="91"
          height="107"
          rx="7"
          fill="var(--card)"
          stroke="var(--illustration)"
          strokeWidth="2"
        />
        <path
          d="M54 93h55M54 103h37"
          stroke="var(--illustration)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="83" cy="53" r="25" fill="var(--accent)" />
        <path
          d="M135 43l4 4 8-9M14 75l6 2M135 91l7 3M26 33l-4-4"
          fill="none"
          stroke="var(--illustration)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <foreignObject x="69" y="39" width="28" height="28">
          <Icon size={28} strokeWidth={1.7} />
        </foreignObject>
        <circle cx="125" cy="113" r="17" fill="var(--success-soft)" />
        <path
          d="M118 113l5 5 9-10"
          fill="none"
          stroke="var(--success)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
export function EmptyState({
  title,
  children,
  action,
  mode,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  mode?: "practice" | "reports" | "meeting";
}) {
  return (
    <div className="empty-library">
      <div>
        <EmptyArt {...(mode ? { mode } : {})} />
        <h2>{title}</h2>
        <p>{children}</p>
        {action}
      </div>
    </div>
  );
}
export function ErrorNotice({ message }: { message: string }) {
  return message ? (
    <div role="alert" className="notice-error">
      {message}
    </div>
  ) : null;
}
export function Busy({ text = "Loading…" }: { text?: string }) {
  return (
    <span className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
      <LoaderCircle size={16} className="animate-spin" />
      {text}
    </span>
  );
}
export function StatsStrip({ stats }: { stats: Stats }) {
  return (
    <div className="stats-strip">
      <div>
        <strong>{stats.speech_seconds.toFixed(1)}s</strong>
        <span>speech processed</span>
      </div>
      <div>
        <strong>{Math.max(0, stats.audio_seconds - stats.speech_seconds).toFixed(1)}s</strong>
        <span>silence skipped</span>
      </div>
      <div>
        <strong>{stats.listener_calls}</strong>
        <span>listener runs</span>
      </div>
      <div>
        <strong>{stats.llm_calls}</strong>
        <span>LLM calls</span>
      </div>
    </div>
  );
}
export function PointBars({
  categories,
  scores,
  covered = {},
  threshold,
}: {
  categories: Category[];
  scores: Record<string, number>;
  covered?: Record<string, unknown>;
  threshold: number;
}) {
  return (
    <div>
      {categories.map((cat) => {
        const score = Math.min(1, Math.max(0, scores[cat.id] ?? 0));
        const done = !!covered[cat.id];
        return (
          <div key={cat.id} className={`point-row ${done ? "covered" : ""}`}>
            <div className="flex items-start gap-3">
              {done ? (
                <CircleCheck className="mt-0.5 shrink-0" size={22} />
              ) : (
                <Circle className="mt-0.5 shrink-0 text-muted-foreground" size={22} />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="font-bold">{cat.label}</span>
                  <span className="text-xs">{Math.round(score * 100)}%</span>
                </div>
                <div className="score-track">
                  <div className="score-fill" style={{ width: `${score * 100}%` }} />
                  <div className="score-marker" style={{ left: `${threshold * 100}%` }} />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function categoryStyle(color?: string): CSSProperties {
  return { "--category-color": color ?? "var(--primary)" } as CSSProperties;
}
export function CategoryTag({ label, color }: { label: string; color?: string }) {
  return (
    <span className="category-tag" style={categoryStyle(color)}>
      {label}
    </span>
  );
}
export function MomentCard({ moment }: { moment: import("@/lib/oral-types").Moment }) {
  return (
    <article className="moment" style={categoryStyle(moment.color)}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <CategoryTag label={moment.label} color={moment.color} />
        {moment.speaker && <b className="text-xs">{moment.speaker}</b>}
        <span className="text-xs text-muted-foreground">
          {clock(moment.t)} · {Math.round(moment.score * 100)}%
        </span>
      </div>
      {moment.pending ? (
        <div className="minute-pending">LLM writing minute…</div>
      ) : (
        moment.note && <p className="mb-1 text-sm font-bold">{moment.note}</p>
      )}
      <p className="text-sm text-muted-foreground">“{moment.text}”</p>
    </article>
  );
}
export function meta(title: string, description: string) {
  return {
    meta: [
      { title: `${title} · Oral Practice` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · Oral Practice` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
export { Check };
