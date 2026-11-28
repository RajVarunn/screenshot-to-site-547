export const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8765";
export const MEETING_THRESHOLD = 0.55;
export function mediaUrl(url: string) {
  return url.startsWith("/") ? `${API_BASE}${url}` : url;
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body && typeof options.body === "string"
        ? { "Content-Type": "application/json" }
        : {}),
      ...options.headers,
    },
    signal: options.signal ?? AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `The local server returned ${response.status}. Please try again.`);
  }
  return response.json() as Promise<T>;
}
export function post<T>(path: string, body: unknown = {}) {
  return api<T>(path, { method: "POST", body: JSON.stringify(body) });
}
export function clock(seconds: number) {
  const n = Math.max(0, Math.floor(seconds));
  return `${Math.floor(n / 60)
    .toString()
    .padStart(2, "0")}:${(n % 60).toString().padStart(2, "0")}`;
}
export function qualifyingCount(utterances: { text: string }[]) {
  return utterances.filter((u) => u.text.trim().split(/\s+/).filter(Boolean).length >= 3).length;
}
export function appendLane(scores: number[], score: number) {
  return [...scores, score].slice(-40);
}
export function errorText(error: unknown) {
  return error instanceof TypeError
    ? "Could not reach your local server. Check that it is running and allows this app to connect."
    : error instanceof Error
      ? error.message
      : "Something went wrong. Please try again.";
}
export const replayLines = [
  "Okay, thanks for coming, everyone. Let's get started.",
  "The topic today is the oral practice pilot for Primary 6.",
  "Who doesn't love a long meeting on a Friday afternoon?",
  "How many students will be in the pilot?",
  "Three classes, so about a hundred and twenty students.",
  "The headsets will cost about two thousand dollars for the whole batch.",
  "Honestly, I disagree. Buying new headsets is a waste when the laptops already have microphones.",
  "Thanks Priya, that's a really good point.",
  "We haven't decided anything yet, so let's hear from everyone first.",
  "I'm worried the classroom will be too noisy for the speech recognition to work.",
  "No worries, the library is always quiet in the afternoon.",
  "Okay, we've decided. We'll use the laptop microphones and run the sessions in the library.",
  "Priya, can you prepare five stimulus sets for the first week?",
  "Sure, I'll have them ready by the twentieth of January.",
  "I'll install the app on all the library laptops this Friday.",
  "For privacy, the students' voice recordings stay on the device and are never uploaded.",
  "Great, that's everything. Let's meet again in two weeks to review the results.",
];
