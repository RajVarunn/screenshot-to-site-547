import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, FileText, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, clock, errorText, MEETING_THRESHOLD, post } from "@/lib/oral-api";
import type {
  MeetingReport,
  OralReport,
  PracticeSet,
  Report,
  TimelinePoint,
} from "@/lib/oral-types";
import { Board } from "./board";
import { RecallCard } from "./call";
import { dateItems, moneyItems, MoneyScene, TimelineScene } from "./presenter";
import {
  Busy,
  CategoryTag,
  categoryStyle,
  EmptyState,
  ErrorNotice,
  PageHeading,
  StatsStrip,
  useConnection,
  useLocalQuery,
} from "./shared";
function dateLabel(date: string) {
  const value = new Date(date);
  return Number.isNaN(value.getTime())
    ? date
    : value.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" });
}
export function ReportsPage({ session }: { session: string | undefined }) {
  const { online, status } = useConnection();
  const navigate = useNavigate();
  const reports = useLocalQuery<Report[]>("reports", "/api/reports");
  const list = [...(reports.data ?? [])].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
  const selected = session || list[0]?.session_id;
  const detail = useQuery({
    queryKey: ["report", selected],
    queryFn: () => api<Report>(`/api/reports/${selected}`),
    enabled: online && !!selected,
    retry: false,
  });
  return (
    <>
      <PageHeading
        eyebrow="Your progress"
        title="Every conversation counts."
        description="Look back at the ideas you shared and the moments you caught."
      />
      <ErrorNotice
        message={
          reports.error ? errorText(reports.error) : detail.error ? errorText(detail.error) : ""
        }
      />
      <div className="split-layout">
        <aside>
          <div className="mb-4 flex justify-between">
            <h2 className="text-sm font-extrabold">Recent reports</h2>
            <span className="text-xs text-muted-foreground">{list.length}</span>
          </div>
          <div className="sidebar-list">
            {reports.isFetching && <Busy />}
            {list.map((report) => (
              <Button
                key={report.session_id}
                variant="ghost"
                className={`list-item ${selected === report.session_id ? "selected" : ""}`}
                onClick={() => {
                  void navigate({ to: "/reports", search: { session: report.session_id } });
                }}
              >
                {report.kind === "meeting" ? (
                  <Users size={17} className="shrink-0" />
                ) : (
                  <FileText size={17} className="shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold">{report.set_title}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {report.kind === "meeting" ? "Meeting" : report.student || "Oral practice"} ·{" "}
                    {dateLabel(report.date)}
                  </div>
                </div>
              </Button>
            ))}
            {!list.length && <p className="py-5 text-sm text-muted-foreground">No reports yet.</p>}
          </div>
        </aside>
        <main className="min-w-0">
          {detail.isFetching ? (
            <div className="loading-block flex items-center justify-center">
              <Busy text="Opening your report…" />
            </div>
          ) : detail.data ? (
            detail.data.kind === "meeting" ? (
              <MeetingDetail report={detail.data} />
            ) : (
              <OralDetail report={detail.data} threshold={status?.threshold ?? 0.6} />
            )
          ) : (
            <EmptyState title="Your progress, in your own words" mode="reports">
              Finish a practice session or meeting to see its report here.
            </EmptyState>
          )}
        </main>
      </div>
    </>
  );
}
// Oral-practice points have no server colour; give each line its own so they can be told apart.
const ORAL_PALETTE = [
  "#2f5bd3",
  "#1f8a4c",
  "#c2410c",
  "#7c3aed",
  "#0e7490",
  "#b91c1c",
  "#a16207",
  "#be185d",
];
function Timeline({
  timeline,
  categories,
  threshold,
}: {
  timeline: TimelinePoint[];
  categories: { id: string; label: string; color?: string }[];
  threshold: number;
}) {
  if (!timeline.length)
    return (
      <p className="py-5 text-sm text-muted-foreground">No listener readings were recorded.</p>
    );
  return (
    <div className="timeline">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={timeline.map((p) => ({ t: p.t, ...p.scores }))}
          margin={{ top: 10, right: 10, left: -20, bottom: 5 }}
        >
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="t" tickFormatter={clock} stroke="var(--muted-foreground)" fontSize={11} />
          <YAxis
            domain={[0, 1]}
            tickFormatter={(v) => `${Math.round(Number(v) * 100)}%`}
            stroke="var(--muted-foreground)"
            fontSize={11}
          />
          <Tooltip
            labelFormatter={(v) => clock(Number(v))}
            formatter={(v: number) => `${Math.round(v * 100)}%`}
            contentStyle={{
              background: "var(--card)",
              borderColor: "var(--border)",
              borderRadius: 6,
              fontSize: 12,
            }}
          />
          <ReferenceLine y={threshold} stroke="var(--muted-foreground)" strokeDasharray="5 4" />
          {categories.map((c, i) => (
            <Line
              key={c.id}
              type="monotone"
              dataKey={c.id}
              name={c.label}
              stroke={c.color ?? ORAL_PALETTE[i % ORAL_PALETTE.length] ?? "#2f5bd3"}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap justify-center gap-2">
        {categories.map((c, i) => (
          <CategoryTag
            key={c.id}
            label={c.label}
            color={c.color ?? ORAL_PALETTE[i % ORAL_PALETTE.length] ?? "#2f5bd3"}
          />
        ))}
      </div>
    </div>
  );
}
function ReportHeader({
  report,
  value,
  label,
  children,
}: {
  report: Report;
  value: string;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="panel p-6">
      <div className="flex flex-wrap justify-between gap-5">
        <div>
          <span className="eyebrow">
            {report.kind === "meeting" ? "Meeting report" : "Oral practice report"}
          </span>
          <h2 className="text-2xl font-extrabold">{report.set_title}</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            {report.kind !== "meeting" && `${report.student || "Student"} · `}
            {dateLabel(report.date)} · {clock(report.duration)}
          </p>
        </div>
        <div className="text-right">
          <div className="text-4xl font-extrabold text-primary">{value}</div>
          <span className="text-xs text-muted-foreground">{label}</span>
        </div>
      </div>
      {children}
    </div>
  );
}
function OralDetail({ report, threshold }: { report: OralReport; threshold: number }) {
  const { online } = useConnection();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [adding, setAdding] = useState<number | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  async function addPoint(text: string, index: number) {
    const label = window.prompt("What would you like to call this point?");
    if (!label?.trim()) return;
    setAdding(index);
    setError("");
    try {
      const sets = await api<PracticeSet[]>("/api/sets");
      const set = sets.find((s) => s.id === report.set_id);
      if (!set) throw new Error("The original stimulus set is no longer available.");
      await post("/api/sets", {
        ...set,
        categories: [
          ...set.categories,
          { label: label.trim(), tag: "", description: text, prompt: "" },
        ],
      });
      setAdded((prev) => [...prev, text]);
      await queryClient.invalidateQueries({ queryKey: ["sets"] });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setAdding(null);
    }
  }
  const missed = report.categories.filter((c) => !c.covered);
  const covered = report.categories.filter((c) => c.covered);
  return (
    <>
      <ErrorNotice message={error} />
      <ReportHeader
        report={report}
        value={`${covered.length}/${report.categories.length}`}
        label="points covered"
      />
      <section className="report-section panel p-6">
        <div className="flex items-center gap-2">
          <h3 className="section-title">Missed</h3>
          <span className="rounded bg-danger-soft px-2 py-0.5 text-xs font-bold text-destructive">
            {missed.length}
          </span>
        </div>
        {missed.length ? (
          missed.map((c) => (
            <div className="report-point" key={c.id}>
              <h4 className="text-sm font-bold">{c.label}</h4>
              <p className="mt-1 text-xs text-muted-foreground">
                Listener confidence at the end: {Math.round(c.final_score * 100)}%
              </p>
            </div>
          ))
        ) : (
          <p className="mt-4 text-sm text-success">You covered every point.</p>
        )}
      </section>
      <section className="report-section panel p-6">
        <div className="flex items-center gap-2">
          <h3 className="section-title">Not in your list</h3>
          <span className="rounded bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning">
            {report.new_points.length}
          </span>
        </div>
        {report.new_points.length ? (
          report.new_points.map((p, i) => (
            <div
              className="report-point flex items-start justify-between gap-4"
              key={`${p.text}-${i}`}
            >
              <p className="text-sm">{p.text}</p>
              <Button
                variant="outline"
                size="sm"
                disabled={!online || adding !== null || added.includes(p.text)}
                onClick={() => {
                  void addPoint(p.text, i);
                }}
              >
                {added.includes(p.text) ? <CheckCircle2 /> : <Plus />}
                {added.includes(p.text) ? "Added" : adding === i ? "Adding…" : "Add as point"}
              </Button>
            </div>
          ))
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No additional points were picked up.</p>
        )}
      </section>
      <section className="report-section panel p-6">
        <div className="flex items-center gap-2">
          <h3 className="section-title">Covered</h3>
          <span className="rounded bg-success-soft px-2 py-0.5 text-xs font-bold text-success">
            {covered.length}
          </span>
        </div>
        {covered.map((c) => (
          <div className="report-point" key={c.id}>
            <div className="flex justify-between gap-3">
              <h4 className="flex items-center gap-2 text-sm font-bold text-success">
                <CheckCircle2 size={16} />
                {c.label}
              </h4>
              {c.detail && (
                <span className="text-xs text-muted-foreground">
                  {c.detail.t.toFixed(1)}s · {Math.round(c.detail.score * 100)}%
                </span>
              )}
            </div>
            {c.detail && (
              <p className="mt-2 text-sm text-muted-foreground">“{c.detail.evidence}”</p>
            )}
          </div>
        ))}
      </section>
      <section className="report-section panel p-6">
        <h3 className="section-title">Listener timeline</h3>
        <Timeline timeline={report.timeline} categories={report.categories} threshold={threshold} />
      </section>
      <section className="report-section panel p-6">
        <h3 className="section-title">Transcript</h3>
        <p className="mt-4 whitespace-pre-wrap text-sm">
          {report.transcript || "No transcript was recorded."}
        </p>
      </section>
      <section className="report-section panel p-6">
        <h3 className="section-title">Examiner</h3>
        {report.examiner.map((e, i) => (
          <div className="report-point" key={i}>
            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span>{clock(e.t)}</span>
              <CategoryTag label={e.source === "llm" ? "LLM" : "Template"} />
            </div>
            <p className="text-sm">{e.text}</p>
          </div>
        ))}
      </section>
      <StatsStrip stats={report.stats} />
    </>
  );
}
function MeetingDetail({ report }: { report: MeetingReport }) {
  const decisions = report.moments.filter((m) => m.cat === "decision");
  const actions = report.moments.filter((m) => m.cat === "action");
  const other = report.moments.filter((m) => m.cat !== "decision" && m.cat !== "action");
  return (
    <>
      <ReportHeader report={report} value={String(report.moments.length)} label="moments captured">
        <p className="mt-5 border-t border-border pt-4 text-sm">{report.summary}</p>
        {report.participants?.length ? (
          <p className="mt-2 text-xs text-muted-foreground">
            With {report.participants.join(", ")}
          </p>
        ) : null}
      </ReportHeader>
      <div className="mt-7">
        <Board
          moments={report.moments}
          categories={report.categories.map((c) => ({ ...c, color: c.color ?? "var(--primary)" }))}
          {...(report.talk ? { talk: report.talk } : {})}
          expanded
        />
      </div>
      {report.recalls?.length ? (
        <section className="report-section panel mt-5 p-6">
          <h3 className="section-title">Answered from memory</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Questions the listener answered from earlier in the meeting, each checked against what
            was actually said.
          </p>
          {report.recalls.map((r) => (
            <RecallCard key={r.id} recall={r} />
          ))}
        </section>
      ) : null}
      {(moneyItems(report.moments).length > 0 || dateItems(report.moments).length > 0) && (
        <div className="report-charts mt-5">
          {moneyItems(report.moments).length > 0 && (
            <div
              className="board expanded"
              style={
                {
                  "--accent": report.categories.find((c) => c.id === "money")?.color ?? "#a16207",
                } as React.CSSProperties
              }
            >
              <MoneyScene
                moments={report.moments}
                color={report.categories.find((c) => c.id === "money")?.color ?? "#a16207"}
              />
            </div>
          )}
          {dateItems(report.moments).length > 0 && (
            <div
              className="board expanded"
              style={
                {
                  "--accent":
                    report.categories.find((c) => c.id === "deadline")?.color ?? "#7c3aed",
                } as React.CSSProperties
              }
            >
              <TimelineScene
                moments={report.moments}
                color={report.categories.find((c) => c.id === "deadline")?.color ?? "#7c3aed"}
              />
            </div>
          )}
        </div>
      )}
      <div className="mt-7 grid gap-5 lg:grid-cols-2">
        {[
          { title: "Decisions", items: decisions },
          { title: "Action items", items: actions },
        ].map((group) => (
          <section key={group.title} className="panel p-5">
            <h3 className="section-title">{group.title}</h3>
            {group.items.length ? (
              group.items.map((m) => (
                <div className="report-point" key={m.id}>
                  <p className="text-sm font-bold">{m.note ?? `“${m.text}”`}</p>
                  {m.note && <p className="my-2 text-sm text-muted-foreground">“{m.text}”</p>}
                  <span className="text-xs text-muted-foreground">{clock(m.t)}</span>
                </div>
              ))
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">None recorded.</p>
            )}
          </section>
        ))}
      </div>
      <section className="report-section panel p-6">
        <h3 className="section-title">Everything else</h3>
        {Array.from(new Set(other.map((m) => m.cat))).map((cat) => {
          const moments = other.filter((m) => m.cat === cat);
          return (
            <div className="mt-5" key={cat}>
              <CategoryTag
                label={moments[0]?.label ?? cat}
                {...(moments[0] ? { color: moments[0].color } : {})}
              />
              {moments.map((m) => (
                <div className="report-point" key={m.id}>
                  {m.note && <p className="text-sm font-bold">{m.note}</p>}
                  <p className="text-sm text-muted-foreground">“{m.text}”</p>
                  <span className="text-xs text-muted-foreground">
                    {clock(m.t)} · {Math.round(m.score * 100)}%
                  </span>
                </div>
              ))}
            </div>
          );
        })}
        {!other.length && (
          <p className="mt-4 text-sm text-muted-foreground">No other moments recorded.</p>
        )}
      </section>
      <section className="report-section panel p-6">
        <h3 className="section-title">Listener timeline</h3>
        <Timeline
          timeline={report.timeline}
          categories={report.categories}
          threshold={MEETING_THRESHOLD}
        />
      </section>
      <section className="report-section panel p-6">
        <h3 className="section-title">Transcript</h3>
        {report.utterances.map((u) => (
          <div
            className="transcript-line"
            key={u.i}
            style={categoryStyle(
              report.categories.find((c) => c.id === u.hits[0])?.color ?? "var(--border)",
            )}
          >
            <div className="mb-1 flex flex-wrap items-center gap-2">
              {u.speaker && <b className="text-xs">{u.speaker}</b>}
              <span className="text-xs text-muted-foreground">{clock(u.t)}</span>
              {u.hits.map((id) => {
                const c = report.categories.find((cat) => cat.id === id);
                return (
                  <CategoryTag key={id} label={c?.label ?? id} {...(c ? { color: c.color } : {})} />
                );
              })}
            </div>
            <p className="text-sm">{u.text}</p>
          </div>
        ))}
        {!report.utterances.length && (
          <p className="mt-4 whitespace-pre-wrap text-sm">
            {report.transcript || "No transcript was recorded."}
          </p>
        )}
      </section>
      <StatsStrip stats={report.stats} />
    </>
  );
}
