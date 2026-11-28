import { API_BASE } from "./oral-api";
import type { MeetingCategory, MeetingState } from "./oral-types";

export type CallPeer = { id: string; name: string; speaking: boolean };
export type CallInfo = {
  title: string;
  ended: boolean;
  report_id: string | null;
  peers: CallPeer[];
  /** Only returned to the host laptop: the link friends on the Wi-Fi open. */
  join_url?: string;
};
export type CallMessage = {
  seq: number;
  to: string | null;
  from: string;
  type: "offer" | "answer" | "candidate" | "left";
  data: unknown;
};
export type CallState = MeetingState & { categories: MeetingCategory[]; title: string };
export type CallPoll = {
  messages: CallMessage[];
  seq: number;
  peers: CallPeer[];
  ended: boolean;
  report_id: string | null;
  state: CallState;
};
export type CallJoin = CallState & { peer: string; name: string };

/** Every call request carries the room's secret token from the invite link. */
export async function callApi<T>(
  room: string,
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE}/api/call/${room}/${path}`, {
    ...init,
    headers: {
      "X-Room-Token": token,
      ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    let message = `The host laptop returned ${response.status}.`;
    try {
      message = ((await response.json()) as { error?: string }).error ?? message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export function callPost<T>(room: string, token: string, path: string, body: unknown = {}) {
  return callApi<T>(room, token, path, { method: "POST", body: JSON.stringify(body) });
}
