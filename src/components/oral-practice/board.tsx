import { Bot, Maximize2, Minimize2 } from "lucide-react";
import type { MeetingCategory, Moment } from "@/lib/oral-types";
import { moneyIn, moneyLabel } from "./presenter";

/**
 * The listener's whiteboard: sticky notes and small graphs built only from flagged moments
 * (and per-speaker word counts), so nothing on it is invented.
 */
type Props = {
  moments: Moment[];
  categories: MeetingCategory[];
  talk?: Record<string, number>;
  expanded?: boolean;
  onToggle?: () => void;
  live?: boolean;
  title?: string;
};

const COLUMNS: { cat: string; title: string; empty: string }[] = [
  { cat: "decision", title: "Decisions", empty: "Nothing decided yet" },
  { cat: "action", title: "Action items", empty: "No tasks yet" },
  { cat: "risk", title: "Risks & concerns", empty: "No concerns raised" },
  { cat: "question", title: "Questions", empty: "No questions yet" },
];
const SPEAKER_COLORS = ["#2f5bd3", "#1f8a4c", "#c2410c", "#7c3aed", "#0e7490", "#be185d"];

export { moneyIn };
const fmtMoney = (n: number) =>
  n >= 1e6
    ? `$${(n / 1e6).toFixed(1)}M`
    : n >= 1e3
      ? `$${(n / 1e3).toFixed(n % 1e3 ? 1 : 0)}k`
      : `$${n}`;

export function Board({
  moments,
  categories,
  talk = {},
  expanded,
  onToggle,
  live,
  title = "Listener's whiteboard",
}: Props) {
  const color = (cat: string) => categories.find((c) => c.id === cat)?.color ?? "var(--primary)";
  const active = COLUMNS.filter((c) => categories.some((x) => x.id === c.cat));
  const speakers = Object.entries(talk).sort((a, b) => b[1] - a[1]);
  const totalWords = speakers.reduce((a, [, n]) => a + n, 0);
  const money = moments
    .filter((m) => m.cat === "money")
    .map((m) => ({ m, amount: moneyIn(m.text) }))
    .filter((x): x is { m: Moment; amount: number } => x.amount !== null);
  const maxMoney = Math.max(1, ...money.map((x) => x.amount));
  const counts = categories
    .map((c) => ({ c, n: moments.filter((m) => m.cat === c.id).length }))
    .filter((x) => x.n > 0);
  const maxCount = Math.max(1, ...counts.map((x) => x.n));
  const empty = moments.length === 0 && totalWords === 0;

  return (
    <div className={`board ${expanded ? "expanded" : ""}`}>
      <div className="board-head">
        <span className="board-avatar">
          <Bot size={15} />
        </span>
        <b>{title}</b>
        {live && <span className="board-live">listening</span>}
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

      {empty ? (
        <div className="board-empty">
          <p>An empty board, for now.</p>
          <span>Decisions, tasks, concerns and graphs appear here as you talk.</span>
        </div>
      ) : (
        <div className="board-body">
          <div className="board-columns">
            {active.map((col) => {
              const items = moments.filter((m) => m.cat === col.cat);
              const shown = items.slice(expanded ? -6 : -1).reverse();
              return (
                <section key={col.cat}>
                  <h4 style={{ color: color(col.cat) }}>
                    {col.title} <span>{items.length || ""}</span>
                  </h4>
                  {shown.length ? (
                    shown.map((m, i) => (
                      <div
                        key={m.id}
                        className="sticky"
                        style={
                          {
                            "--category-color": color(col.cat),
                            "--tilt": `${((m.id * 37) % 5) - 2}deg`,
                            animationDelay: `${i * 40}ms`,
                          } as React.CSSProperties
                        }
                      >
                        {m.pending ? (
                          <i>writing…</i>
                        ) : (
                          (m.note ?? (m.speaker ? `${m.speaker}: ${m.text}` : m.text))
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="board-none">{col.empty}</p>
                  )}
                  {items.length > shown.length && (
                    <p className="board-none">+{items.length - shown.length} more</p>
                  )}
                </section>
              );
            })}
          </div>

          <div className="board-graphs">
            {speakers.length > 0 && (
              <figure>
                <figcaption>Who's talking</figcaption>
                <div className="talk-bar" role="img" aria-label="Share of words per speaker">
                  {speakers.map(([name, n], i) => (
                    <div
                      key={name}
                      style={{
                        width: `${(n / totalWords) * 100}%`,
                        background: SPEAKER_COLORS[i % SPEAKER_COLORS.length],
                      }}
                      title={`${name}: ${Math.round((n / totalWords) * 100)}%`}
                    />
                  ))}
                </div>
                <div className="talk-legend">
                  {speakers.map(([name, n], i) => (
                    <span key={name}>
                      <i style={{ background: SPEAKER_COLORS[i % SPEAKER_COLORS.length] }} />
                      {name} {Math.round((n / totalWords) * 100)}%
                    </span>
                  ))}
                </div>
              </figure>
            )}
            {money.length > 0 && (
              <figure>
                <figcaption>Money mentioned</figcaption>
                {money.slice(-4).map(({ m, amount }) => (
                  <div className="hbar" key={m.id}>
                    <span className="hbar-label" title={m.text}>
                      {m.note?.includes(" - ") ? m.note.split(" - ")[0] : moneyLabel(m.text)}
                    </span>
                    <div className="hbar-track">
                      <div
                        style={{
                          width: `${(amount / maxMoney) * 100}%`,
                          background: color("money"),
                        }}
                      />
                    </div>
                    <b>{fmtMoney(amount)}</b>
                  </div>
                ))}
              </figure>
            )}
            {counts.length > 0 && (
              <figure>
                <figcaption>What's come up</figcaption>
                <div className="vbars">
                  {counts.map(({ c, n }) => (
                    <div key={c.id} title={`${c.label}: ${n}`}>
                      <b>{n}</b>
                      <div style={{ height: `${(n / maxCount) * 100}%`, background: c.color }} />
                      <span>{c.label.split(/[ /]/)[0]}</span>
                    </div>
                  ))}
                </div>
              </figure>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
