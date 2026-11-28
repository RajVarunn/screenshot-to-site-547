import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CalendarDays,
  CheckCircle2,
  CircleHelp,
  History,
  Coins,
  Maximize2,
  Minimize2,
  Pin,
  TrendingUp,
  Zap,
} from "lucide-react";
import type { MeetingCategory, Moment, Recall } from "@/lib/oral-types";

/**
 * The listener's whiteboard as a live presenter: when a moment is flagged it draws a visual
 * for it (a chart for money, a timeline for dates, a card for a decision…), holds it for a
 * few seconds, then moves on to the next one, or back to "listening".
 */
const HOLD_MS: Record<string, number> = { money: 7000, deadline: 7000, stat: 7000, recall: 9000 };
const DEFAULT_HOLD = 5000;
const MAX_QUEUE = 3; // if people talk fast, skip the oldest rather than fall behind

type Props = {
  moments: Moment[];
  /** Answers from meeting memory; shown as their own scene. */
  recalls?: Recall[];
  categories: MeetingCategory[];
  expanded?: boolean;
  onToggle?: () => void;
};

type Item = Moment & { recall?: Recall };
const RECALL_ID = 1_000_000; // keeps memory answers apart from moment ids

export function Presenter({
  moments: flagged,
  recalls = [],
  categories,
  expanded,
  onToggle,
}: Props) {
  // memory answers ride the same queue as moments
  const moments: Item[] = useMemo(
    () => [
      ...flagged,
      ...recalls.map((r) => ({
        id: RECALL_ID + r.id,
        cat: "recall",
        label: "From earlier",
        color: "#0f766e",
        t: r.t,
        text: r.question,
        score: r.support,
        note: r.answer,
        recall: r,
      })),
    ],
    [flagged, recalls],
  );
  const [current, setCurrent] = useState<number | null>(null); // moment id on screen
  const [until, setUntil] = useState(0);
  const queue = useRef<number[]>([]);
  const seen = useRef<Set<number> | null>(null); // ids already queued or shown
  const [, tick] = useState(0);

  // queue new moments (ones already there when you join are not replayed)
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(moments.map((m) => m.id));
      return;
    }
    const fresh = moments.filter((m) => !seen.current!.has(m.id)).map((m) => m.id);
    if (fresh.length) {
      fresh.forEach((id) => seen.current!.add(id));
      queue.current.push(...fresh);
      queue.current = queue.current.slice(-MAX_QUEUE);
    }
  }, [moments.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // advance: show the next queued moment when the current one's time is up
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      if (now >= until) {
        const next = queue.current.shift();
        if (next !== undefined) {
          const m = moments.find((x) => x.id === next);
          setCurrent(next);
          setUntil(now + (HOLD_MS[m?.cat ?? ""] ?? DEFAULT_HOLD));
        } else if (current !== null) {
          setCurrent(null);
        }
      }
      tick((t) => t + 1); // drives the progress bar
    }, 200);
    return () => clearInterval(id);
  }, [until, current, moments]);

  const m = current === null ? null : (moments.find((x) => x.id === current) ?? null);
  const color = (cat: string) =>
    cat === "recall"
      ? "#0f766e"
      : (categories.find((c) => c.id === cat)?.color ?? "var(--primary)");
  const hold = m ? (HOLD_MS[m.cat] ?? DEFAULT_HOLD) : 1;
  const left = Math.max(0, until - Date.now());

  return (
    <div className={`board presenter ${expanded ? "expanded" : ""}`}>
      <div className="board-head">
        <span className="board-avatar">
          <Bot size={15} />
        </span>
        <b>Listener</b>
        <span className="board-live">{m ? "presenting" : "listening"}</span>
        {onToggle && (
          <button
            type="button"
            className="board-toggle"
            onClick={onToggle}
            aria-label={expanded ? "Shrink whiteboard" : "Expand whiteboard"}
            title={expanded ? "Shrink" : "Expand"}
          >
            {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        )}
      </div>
      <div className="scene-wrap">
        {m ? (
          <div
            className="scene"
            key={m.id}
            style={{ "--accent": color(m.cat) } as React.CSSProperties}
          >
            <Scene moment={m} moments={moments} color={color} />
          </div>
        ) : (
          <Idle />
        )}
      </div>
      {m && (
        <div className="scene-progress">
          <div style={{ width: `${(left / hold) * 100}%`, background: color(m.cat) }} />
        </div>
      )}
    </div>
  );
}

function Idle() {
  return (
    <div className="scene-idle">
      <div className="wave" aria-hidden>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} style={{ animationDelay: `${i * 0.12}s` }} />
        ))}
      </div>
      <p>Listening…</p>
      <span>Charts and cards appear here when money, dates or decisions come up.</span>
    </div>
  );
}

function Scene({
  moment,
  moments,
  color,
}: {
  moment: Moment;
  moments: Moment[];
  color: (cat: string) => string;
}) {
  const who = moment.speaker ? `${moment.speaker}` : "";
  const rec = (moment as Item).recall;
  if (rec)
    return (
      <div className="scene-recall">
        <span className="scene-kicker">
          <History size={14} /> From earlier in the meeting
        </span>
        <p className="recall-q">
          {rec.asker ? `${rec.asker} asked: ` : ""}“{rec.question}”
        </p>
        <p className="recall-a">{rec.answer}</p>
        <p className="recall-src">
          {rec.source.speaker ? `${rec.source.speaker} at ` : "At "}
          {clockOf(rec.source.t)}: “{rec.source.text}”
        </p>
      </div>
    );
  switch (moment.cat) {
    case "money":
      return <MoneyScene moments={moments} highlight={moment.id} color={color("money")} />;
    case "deadline":
      return <TimelineScene moments={moments} highlight={moment.id} color={color("deadline")} />;
    case "stat":
      return <StatScene moment={moment} />;
    case "decision":
      return (
        <Card icon={<CheckCircle2 />} kicker="Decided" who={who} big>
          {(moment.note ?? moment.text).replace(/^Decided:\s*/i, "")}
        </Card>
      );
    case "action": {
      const parts = (moment.note ?? "").split(" - ");
      const owner = moment.note && parts.length > 1 ? (parts[0] ?? "") : "";
      const task = moment.note && parts.length > 1 ? parts.slice(1).join(" - ") : moment.text;
      const due = parseWhen(moment.text) ?? parseWhen(task);
      return (
        <div className="scene-task">
          <span className="scene-kicker">
            <Pin size={14} /> New task
          </span>
          <div className="task-row">
            <span className="task-avatar">
              {owner && owner !== "Owner TBC" ? initials(owner) : "?"}
            </span>
            <div>
              <p className="task-text">{moment.pending ? "…" : task}</p>
              <p className="task-meta">
                {owner || "Owner TBC"}
                {due && (
                  <>
                    {" · due "}
                    <b>{fmtDate(due)}</b>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      );
    }
    case "risk":
      return (
        <Card icon={<AlertTriangle />} kicker="Concern raised" who={who}>
          “{moment.text}”
        </Card>
      );
    case "disagree":
      return (
        <Card icon={<Zap />} kicker="Pushback" who={who}>
          “{moment.text}”
        </Card>
      );
    case "question":
      return (
        <div className="scene-question">
          <CircleHelp className="q-icon" />
          <p>{moment.text}</p>
          {who && <span>asked by {who}</span>}
        </div>
      );
    default:
      return (
        <Card icon={<Pin />} kicker={moment.label} who={who}>
          “{moment.text}”
        </Card>
      );
  }
}

function Card({
  icon,
  kicker,
  who,
  big,
  children,
}: {
  icon: React.ReactNode;
  kicker: string;
  who: string;
  big?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`scene-card ${big ? "big" : ""}`}>
      <span className="scene-kicker">
        {icon} {kicker}
      </span>
      <p>{children}</p>
      {who && <span className="scene-who">— {who}</span>}
    </div>
  );
}

// ---------- money ----------
export function moneyItems(moments: Moment[]) {
  return moments
    .filter((m) => m.cat === "money")
    .map((m) => {
      const amount = moneyIn(m.text) ?? moneyIn(m.note ?? "");
      const label =
        m.note && m.note.includes(" - ")
          ? (m.note.split(" - ")[0] ?? "").trim()
          : moneyLabel(m.text);
      return { id: m.id, amount, label };
    })
    .filter((x): x is { id: number; amount: number; label: string } => x.amount !== null);
}
export const fmtMoney = (n: number) =>
  n >= 1e6
    ? `$${(n / 1e6).toFixed(1)}M`
    : n >= 1e3
      ? `$${(n / 1e3).toFixed(n % 1e3 ? 1 : 0)}k`
      : `$${n.toLocaleString()}`;

export function MoneyScene({
  moments,
  highlight,
  color,
}: {
  moments: Moment[];
  highlight?: number;
  color: string;
}) {
  const items = moneyItems(moments).slice(-5);
  const max = Math.max(1, ...items.map((x) => x.amount));
  const total = moneyItems(moments).reduce((a, x) => a + x.amount, 0);
  if (!items.length)
    return (
      <Card icon={<Coins />} kicker="Money mentioned" who="">
        An amount came up.
      </Card>
    );
  return (
    <div className="scene-chart">
      <span className="scene-kicker">
        <Coins size={14} /> Money on the table
      </span>
      <div className="money-bars">
        {items.map((x, i) => (
          <div key={x.id} className={`money-row ${x.id === highlight ? "hot" : ""}`}>
            <span className="money-label">{x.label}</span>
            <div className="money-track">
              <div
                style={{
                  width: `${(x.amount / max) * 100}%`,
                  background: color,
                  animationDelay: `${i * 80}ms`,
                }}
              />
            </div>
            <b>{fmtMoney(x.amount)}</b>
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <p className="money-total">
          Total mentioned <b>{fmtMoney(total)}</b>
        </p>
      )}
    </div>
  );
}

// ---------- dates ----------
export function dateItems(moments: Moment[]) {
  return moments
    .filter((m) => m.cat === "deadline")
    .map((m) => {
      const [what, when] =
        m.note && m.note.includes(" - ")
          ? [m.note.split(" - ")[0] ?? "", m.note.split(" - ").slice(1).join(" - ")]
          : [m.text.slice(0, 32), m.text];
      // the LLM may paraphrase "in two weeks" as "next week": read the date from what was said
      const date = parseWhen(m.text) ?? parseWhen(when);
      const task = moments.find(
        (x) => x.cat === "action" && x.t === m.t && x.note?.includes(" - "),
      );
      const label = task
        ? task.note!.split(" - ")[1]!
        : what.trim() && what.trim() !== m.speaker
          ? what.trim()
          : m.text.slice(0, 32);
      return { id: m.id, what: label, date };
    })
    .filter((x): x is { id: number; what: string; date: Date } => x.date !== null);
}

export function TimelineScene({
  moments,
  highlight,
  color,
}: {
  moments: Moment[];
  highlight?: number;
  color: string;
}) {
  const items = dateItems(moments).sort((a, b) => a.date.getTime() - b.date.getTime());
  const today = startOfDay(new Date());
  const last = Math.max(today.getTime() + 7 * DAY, ...items.map((x) => x.date.getTime()));
  const span = last - today.getTime() + DAY;
  const pos = (d: Date) => ((d.getTime() - today.getTime()) / span) * 100;
  const current = moments.find((m) => m.id === highlight);
  if (!items.length)
    return (
      <Card icon={<CalendarDays />} kicker="Date mentioned" who={current?.speaker ?? ""}>
        “{current?.text}”
      </Card>
    );
  return (
    <div className="scene-chart">
      <span className="scene-kicker">
        <CalendarDays size={14} /> Timeline
      </span>
      <div className="timeline-track">
        <div className="tl-line" style={{ background: color }} />
        <div className="tl-today" style={{ left: "0%" }}>
          <span>Today</span>
        </div>
        {items.map((x, i) => (
          <div
            key={x.id}
            className={`tl-pin ${x.id === highlight ? "hot" : ""} ${i % 2 ? "below" : "above"}`}
            style={
              {
                left: `${Math.min(97, Math.max(3, pos(x.date)))}%`,
                "--accent": color,
              } as React.CSSProperties
            }
          >
            <i />
            <span>
              <b>{fmtDate(x.date)}</b>
              {x.what}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- numbers ----------
function StatScene({ moment }: { moment: Moment }) {
  const nums = numbersIn(moment.text);
  const change = /\b(up|down)\s+from\b|\bfrom\b.+\bto\b|\bcompared\b/i.test(moment.text);
  if (nums.length >= 2 && change) {
    const [a, b] = /\b(up|down)\s+from\b/i.test(moment.text)
      ? [nums[1] ?? 0, nums[0] ?? 0]
      : [nums[0] ?? 0, nums[1] ?? 0];
    const max = Math.max(a, b, 1);
    const pct = a ? Math.round(((b - a) / a) * 100) : 0;
    return (
      <div className="scene-chart">
        <span className="scene-kicker">
          <TrendingUp size={14} /> The numbers
        </span>
        <div className="stat-bars">
          {[
            ["Before", a],
            ["Now", b],
          ].map(([label, v]) => (
            <div key={label as string}>
              <b>{(v as number).toLocaleString()}</b>
              <div style={{ height: `${((v as number) / max) * 100}%` }} />
              <span>{label}</span>
            </div>
          ))}
          <p className={`stat-delta ${pct >= 0 ? "up" : "down"}`}>
            {pct >= 0 ? "▲" : "▼"} {Math.abs(pct)}%
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="scene-big-number">
      <span className="scene-kicker">
        <TrendingUp size={14} /> The numbers
      </span>
      <b>{nums[0]?.toLocaleString() ?? "—"}</b>
      <p>{moment.text}</p>
    </div>
  );
}

// ---------- helpers ----------
const clockOf = (t: number) =>
  `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** "$40,000", "40k dollars", "$2.5 million" → number. Spoken words are left to Whisper's digits. */
export function moneyIn(text: string): number | null {
  const m =
    text.match(/\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|million|m)?\b/i) ??
    text.match(/(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|million)?\s*(?:dollars|SGD|bucks)/i);
  if (!m?.[1]) return null;
  let n = parseFloat(m[1].replace(/,/g, ""));
  const unit = (m[2] ?? "").toLowerCase();
  if (unit === "k" || unit === "thousand") n *= 1e3;
  if (unit === "m" || unit === "million") n *= 1e6;
  return Number.isFinite(n) ? n : null;
}

/** What an amount is for: "…$40,000 for the onboarding screens" → "onboarding screens";
 *  "The headsets will cost about $2000" → "headsets". */
export function moneyLabel(text: string): string {
  const forPart = text.match(
    /\$?[\d,.]+\s*(?:k|thousand|million|dollars)?[^.]*?\b(?:for|on)\s+(?:the\s+|a\s+|our\s+|new\s+)*([^.,]+)/i,
  )?.[1];
  if (forPart && !/^(whole|entire|all|each|every)\b/i.test(forPart)) return cap(forPart.trim());
  const subject = text.match(
    /^(?:so,?\s+|and\s+|well,?\s+)?(?:the\s+|our\s+)?(.+?)\s+(?:will cost|would cost|costs?|quoted|is|was|are|were|comes? to)\b/i,
  )?.[1];
  return cap(
    (subject ?? text)
      .trim()
      .replace(/[.!?]+$/, "")
      .slice(0, 32),
  );
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const DAY = 86400000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const initials = (name: string) =>
  name
    .replace(/^(Mr|Ms|Mrs|Dr)\.?\s+/i, "")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
export const fmtDate = (d: Date) =>
  d.toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });

export function numbersIn(text: string): number[] {
  // whole tokens only, so "20th" is skipped rather than read as "2"
  return [...text.matchAll(/\b\d[\d,]*(?:\.\d+)?(?:st|nd|rd|th)?\b/gi)]
    .map((m) => m[0])
    .filter((tok) => !/(st|nd|rd|th)$/i.test(tok))
    .map((tok) => parseFloat(tok.replace(/,/g, "")))
    .filter((n) => Number.isFinite(n));
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WORD_NUM: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const ORDINALS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
  twentieth: 20,
  thirtieth: 30,
};
function ordinal(word: string): number | null {
  const w = word.toLowerCase().replace(/\s+/g, "-");
  if (/^\d{1,2}(st|nd|rd|th)?$/.test(w)) return parseInt(w, 10);
  if (ORDINALS[w]) return ORDINALS[w] ?? null;
  const m = w.match(/^(twenty|thirty)-(\w+)$/);
  if (m) return (m[1] === "twenty" ? 20 : 30) + (ORDINALS[m[2] ?? ""] ?? 0);
  return null;
}

/** "by Friday", "next Thursday", "in two weeks", "20th of January", "Jan 5", "tomorrow"… */
export function parseWhen(text: string, now: Date = new Date()): Date | null {
  const s = text.toLowerCase();
  const today = startOfDay(now);
  const add = (days: number) => new Date(today.getTime() + days * DAY);
  if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(s)) return today;
  if (/\btomorrow\b/.test(s)) return add(1);
  const rel =
    s.match(/\b(?:in|within)\s+(a|an|one|two|three|four|five|six|\d+)\s+(day|week|month)s?\b/) ??
    s.match(/\b(a|one|two|three|four|\d+)\s+(day|week|month)s?\s+(?:from now|time)\b/);
  if (rel) {
    const n = WORD_NUM[rel[1] ?? ""] ?? parseInt(rel[1] ?? "1", 10);
    return add(n * (rel[2] === "day" ? 1 : rel[2] === "week" ? 7 : 30));
  }
  if (/\bend of (the )?week\b/.test(s)) return add((5 - today.getDay() + 7) % 7 || 7);
  if (/\bend of (the )?month\b/.test(s))
    return new Date(today.getFullYear(), today.getMonth() + 1, 0);
  if (/\bnext week\b/.test(s)) return add(7);
  if (/\bnext month\b/.test(s)) return add(30);
  const ord = "(\\d{1,2}(?:st|nd|rd|th)?|(?:twenty|thirty)[- ]\\w+|\\w+?(?:st|nd|rd|th))";
  const mon = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
  const dm = s.match(new RegExp(`\\b${ord}\\s+(?:of\\s+)?${mon}\\b`)) ?? null;
  const md = dm ? null : s.match(new RegExp(`\\b${mon}\\s+${ord}\\b`));
  if (dm || md) {
    const day = ordinal((dm ? dm[1] : md?.[2]) ?? "");
    const month = MONTHS.indexOf((dm ? dm[2] : md?.[1]) ?? "");
    if (day && month >= 0) {
      let d = new Date(today.getFullYear(), month, day);
      if (d < today) d = new Date(today.getFullYear() + 1, month, day);
      return d;
    }
  }
  const wd = s.match(/\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (wd) {
    const target = WEEKDAYS.indexOf(wd[2] ?? "");
    return add((target - today.getDay() + 7) % 7 || 7);
  }
  return null;
}
