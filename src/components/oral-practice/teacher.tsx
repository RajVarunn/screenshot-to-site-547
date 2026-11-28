import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Check, FileUp, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, errorText, mediaUrl, post } from "@/lib/oral-api";
import type { PracticeSet } from "@/lib/oral-types";
import {
  Busy,
  EmptyState,
  ErrorNotice,
  PageHeading,
  PointBars,
  useConnection,
  useLocalQuery,
} from "./shared";
const blankSet = (): PracticeSet => ({
  id: "",
  title: "",
  stimulus_kind: "picture",
  stimulus_url: "",
  stimulus_text: "",
  opening_question: "",
  categories: [],
});
export function TeacherPage() {
  const { online, status } = useConnection();
  const queryClient = useQueryClient();
  const sets = useLocalQuery<PracticeSet[]>("sets", "/api/sets");
  const [draft, setDraft] = useState<PracticeSet | null>(null);
  const [sample, setSample] = useState("");
  const [scores, setScores] = useState<Record<string, number> | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  function edit(next: PracticeSet) {
    setDraft(next);
    setSaved(false);
    setScores(null);
  }
  function choose(next: PracticeSet) {
    edit(structuredClone(next));
    setSample("");
    setError("");
  }
  async function save(): Promise<PracticeSet> {
    if (!draft) throw new Error("Choose a set first.");
    if (!draft.title.trim()) throw new Error("Give your stimulus set a title.");
    if (!draft.stimulus_url) throw new Error("Upload a picture or video first.");
    if (!draft.opening_question.trim()) throw new Error("Add an opening question.");
    if (draft.categories.some((c) => !c.label.trim()))
      throw new Error("Give each point a label, or remove the empty row.");
    const { id, ...rest } = draft;
    const result = await post<PracticeSet>("/api/sets", id ? draft : rest);
    setDraft(result);
    setSaved(true);
    await queryClient.invalidateQueries({ queryKey: ["sets"] });
    return result;
  }
  async function run(task: string, action: () => Promise<void>) {
    setBusy(task);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  }
  async function upload(file: File) {
    await run("upload", async () => {
      const result = await api<{ url: string; kind: "picture" | "video" }>("/api/media", {
        method: "POST",
        headers: { "X-Filename": file.name },
        body: file,
      });
      if (draft) edit({ ...draft, stimulus_url: result.url, stimulus_kind: result.kind });
    });
  }
  async function remove(target: PracticeSet | null = draft) {
    if (!target?.id || !window.confirm(`Delete “${target.title}”? This cannot be undone.`)) return;
    await run("delete", async () => {
      await api(`/api/sets/${target.id}`, { method: "DELETE" });
      if (draft?.id === target.id) setDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["sets"] });
    });
  }
  return (
    <>
      <PageHeading
        eyebrow="For teachers"
        title="Make room for good ideas."
        description="Choose a stimulus and the points you’d like your students to explore."
        action={
          <Button onClick={() => choose(blankSet())}>
            <Plus />
            New set
          </Button>
        }
      />
      <ErrorNotice message={error || (sets.error ? errorText(sets.error) : "")} />
      <div className="split-layout">
        <aside>
          <div className="mb-4 flex justify-between">
            <h2 className="text-sm font-extrabold">Stimulus sets</h2>
            <span className="text-xs text-muted-foreground">{sets.data?.length ?? 0}</span>
          </div>
          <div className="sidebar-list">
            {sets.isFetching && <Busy />}
            {sets.data?.map((set) => (
              <div key={set.id} className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  className={`list-item min-w-0 flex-1 ${draft?.id === set.id ? "selected" : ""}`}
                  onClick={() => choose(set)}
                >
                  <BookOpen size={17} className="shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold">{set.title}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {set.stimulus_kind === "video" ? "Video" : "Picture"} ·{" "}
                      {set.categories.length} points
                    </div>
                  </div>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  title={`Delete “${set.title}”`}
                  aria-label={`Delete ${set.title}`}
                  disabled={!online || !!busy}
                  onClick={() => {
                    void remove(set);
                  }}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
            {!sets.data?.length && (
              <p className="py-5 text-sm text-muted-foreground">
                {online ? "No sets yet." : "Your sets will appear when the local server connects."}
              </p>
            )}
          </div>
        </aside>
        <main className="min-w-0">
          {!draft ? (
            <EmptyState
              title="A starting point for great conversations"
              action={
                <Button onClick={() => choose(blankSet())}>
                  <Plus />
                  Create a stimulus set
                </Button>
              }
            >
              Choose a set to edit, or make a new one.
            </EmptyState>
          ) : (
            <div className="panel editor">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="section-title">
                  {draft.id ? "Edit stimulus set" : "New stimulus set"}
                </h2>
                {draft.id && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive"
                    disabled={!online || !!busy}
                    onClick={() => {
                      void remove();
                    }}
                  >
                    <Trash2 />
                    {busy === "delete" ? "Deleting…" : "Delete set"}
                  </Button>
                )}
              </div>
              <div className="field">
                <label className="field-label" htmlFor="set-title">
                  Title
                </label>
                <Input
                  id="set-title"
                  placeholder="Give your set a title"
                  value={draft.title}
                  onChange={(e) => edit({ ...draft, title: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="field-label">Stimulus</label>
                <input
                  ref={uploadRef}
                  className="hidden"
                  type="file"
                  accept="image/*,video/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void upload(file);
                    e.target.value = "";
                  }}
                />
                {draft.stimulus_url &&
                  (draft.stimulus_kind === "video" ? (
                    <video
                      controls
                      className="stimulus-media mb-3"
                      src={mediaUrl(draft.stimulus_url)}
                    />
                  ) : (
                    <img
                      className="stimulus-media mb-3"
                      src={mediaUrl(draft.stimulus_url)}
                      alt={draft.stimulus_text || draft.title}
                    />
                  ))}
                <Button
                  variant="outline"
                  onClick={() => uploadRef.current?.click()}
                  disabled={!online || !!busy}
                >
                  <FileUp />
                  {busy === "upload"
                    ? "Uploading…"
                    : draft.stimulus_url
                      ? "Replace picture or video"
                      : "Upload picture or video"}
                </Button>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="stimulus-text">
                  What the stimulus shows
                </label>
                <Textarea
                  id="stimulus-text"
                  placeholder="Describe the scene, people and details…"
                  value={draft.stimulus_text}
                  onChange={(e) => edit({ ...draft, stimulus_text: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="opening">
                  Opening question
                </label>
                <Textarea
                  id="opening"
                  placeholder="What would you like the examiner to ask?"
                  value={draft.opening_question}
                  onChange={(e) => edit({ ...draft, opening_question: e.target.value })}
                />
              </div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="section-title">Points to cover</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    edit({
                      ...draft,
                      categories: [
                        ...draft.categories,
                        { id: "", label: "", tag: "", description: "", prompt: "" },
                      ],
                    })
                  }
                >
                  <Plus />
                  Add point
                </Button>
              </div>
              <p className="mb-5 text-xs text-muted-foreground">
                Short tag: 1–3 words, e.g. suggestion, my own life, cleanliness. This makes the
                listener much more reliable.
              </p>
              <div className="category-editor category-head text-xs font-bold">
                <span>Point to cover</span>
                <span>Short tag</span>
                <span>What counts</span>
                <span>Follow-up if missed</span>
                <span />
              </div>
              {draft.categories.map((category, i) => (
                <div className="category-editor" key={category.id || `new-${i}`}>
                  {(["label", "tag", "description", "prompt"] as const).map((key) => {
                    const change = (value: string) =>
                      edit({
                        ...draft,
                        categories: draft.categories.map((c, j) =>
                          j === i ? { ...c, [key]: value } : c,
                        ),
                      });
                    const props = {
                      "aria-label": `${{ label: "Point to cover", tag: "Short tag", description: "What counts", prompt: "Follow-up if missed" }[key]} ${i + 1}`,
                      value: category[key] ?? "",
                      placeholder: {
                        label: "Point to cover",
                        tag: "Short tag",
                        description: "What counts",
                        prompt: "Follow-up if missed",
                      }[key],
                      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                        change(e.target.value),
                    };
                    return key === "description" || key === "prompt" ? (
                      <Textarea key={key} {...props} />
                    ) : (
                      <Input key={key} {...props} />
                    );
                  })}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="w-7"
                    aria-label={`Remove point ${i + 1}`}
                    title="Remove point"
                    onClick={() =>
                      edit({ ...draft, categories: draft.categories.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
              <div className="mt-6 flex items-center gap-3">
                <Button
                  disabled={!online || !!busy}
                  onClick={() => {
                    void run("save", async () => {
                      await save();
                    });
                  }}
                >
                  <Save />
                  {busy === "save" ? "Saving…" : "Save set"}
                </Button>
                {saved && (
                  <span className="flex items-center gap-1 text-sm text-success">
                    <Check size={15} />
                    Saved
                  </span>
                )}
              </div>
              <section className="mt-8 border-t border-border pt-6">
                <h3 className="section-title">Check a sample answer</h3>
                <Textarea
                  className="mt-4"
                  aria-label="Sample answer"
                  placeholder="Type a sample student answer…"
                  value={sample}
                  onChange={(e) => setSample(e.target.value)}
                />
                <Button
                  className="mt-3"
                  variant="outline"
                  disabled={!online || !!busy || !sample.trim()}
                  onClick={() => {
                    void run("score", async () => {
                      const result = await save();
                      setScores(
                        await post<Record<string, number>>("/api/score", {
                          set_id: result.id,
                          text: sample,
                        }),
                      );
                    });
                  }}
                >
                  <Sparkles />
                  {busy === "score" ? "Checking…" : "Check answer"}
                </Button>
                {scores && (
                  <PointBars
                    categories={draft.categories}
                    scores={scores}
                    covered={Object.fromEntries(
                      Object.entries(scores).filter(
                        ([, score]) => score >= (status?.threshold ?? 0.6),
                      ),
                    )}
                    threshold={status?.threshold ?? 0.6}
                  />
                )}
              </section>
            </div>
          )}
        </main>
      </div>
    </>
  );
}
