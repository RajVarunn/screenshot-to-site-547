export type Category = {
  id: string;
  label: string;
  tag?: string;
  description?: string;
  prompt?: string;
};
export type PracticeSet = {
  id: string;
  title: string;
  stimulus_kind: "picture" | "video";
  stimulus_url: string;
  poster_url?: string;
  stimulus_text: string;
  opening_question: string;
  categories: Category[];
  updated?: string;
};
export type Stats = {
  audio_seconds: number;
  speech_seconds: number;
  listener_calls: number;
  llm_calls: number;
  utterances?: number;
  moments?: number;
};
export type Status = {
  llm: boolean;
  llm_model: string;
  threshold: number;
  device: string;
  speech?: {
    engine: string;
    voice_model: string;
    voice: string | null;
    key_set: boolean;
    error: string | null;
  };
};
export type OralState = {
  id: string;
  committed: string;
  partial: string;
  scores: Record<string, number>;
  covered: Record<string, { t: number; score: number; evidence: string }>;
  events: (
    | { type: "covered"; id: string; label: string }
    | { type: "examiner"; text: string; target: string | null; source: "llm" | "template" }
  )[];
  done: boolean;
  stats: Stats;
  opening?: string;
};
export type Utterance = { i: number; t: number; text: string; hits: string[]; speaker?: string };
export type Moment = {
  id: number;
  cat: string;
  label: string;
  color: string;
  t: number;
  text: string;
  score: number;
  note: string | null;
  pending?: boolean;
  speaker?: string;
};
export type MeetingCategory = { id: string; label: string; color: string };
export type Preset = MeetingCategory & { default: boolean };
export type Recall = {
  id: number;
  t: number;
  question: string;
  asker?: string | null;
  answer: string;
  support: number;
  source: { t: number; speaker?: string | null; text: string };
};
export type MeetingState = {
  id: string;
  kind: "meeting";
  recalls?: Recall[];
  talk?: Record<string, number>;
  partial: string;
  utterances: Utterance[];
  moments: Moment[];
  scores: Record<string, number>;
  events: { type: "moment"; id: number; cat: string; label: string }[];
  stats: Stats;
  categories?: MeetingCategory[];
};
export type TimelinePoint = { t: number; scores: Record<string, number> };
export type OralReport = {
  kind?: undefined;
  session_id: string;
  set_id: string;
  set_title: string;
  student: string;
  date: string;
  duration: number;
  transcript: string;
  coverage: number;
  categories: (Category & {
    covered: boolean;
    detail: { t: number; score: number; evidence: string } | null;
    final_score: number;
  })[];
  new_points: { text: string; best_existing: number; relevance: number | "llm" }[];
  timeline: TimelinePoint[];
  examiner: { t: number; text: string; target: string | null; source: "llm" | "template" }[];
  stats: Stats;
};
export type MeetingReport = {
  kind: "meeting";
  session_id: string;
  set_title: string;
  date: string;
  duration: number;
  summary: string;
  recalls?: Recall[];
  talk?: Record<string, number>;
  participants?: string[];
  transcript: string;
  utterances: Utterance[];
  moments: Moment[];
  categories: MeetingCategory[];
  timeline: TimelinePoint[];
  stats: Stats;
};
export type Report = OralReport | MeetingReport;
