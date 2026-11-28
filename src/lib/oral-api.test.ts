import { afterEach, describe, expect, it, vi } from "vitest";
import {
  API_BASE,
  appendLane,
  clock,
  mediaUrl,
  MEETING_THRESHOLD,
  post,
  qualifyingCount,
  replayLines,
} from "./oral-api";
afterEach(() => vi.unstubAllGlobals());
describe("local API contract", () => {
  it("defaults to the local Python server", () => {
    expect(API_BASE).toBe("http://localhost:8765");
  });
  it("prefixes relative media with the configured server", () => {
    expect(mediaUrl("/media/abc.png")).toBe(`${API_BASE}/media/abc.png`);
    expect(mediaUrl("https://example.org/image.png")).toBe("https://example.org/image.png");
  });
  it("sends typed speech to the session REST endpoint", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ id: "session-one" }) });
    vi.stubGlobal("fetch", fetcher);
    await post("/api/session/session-one/text", { text: "I would help keep the park clean." });
    expect(fetcher).toHaveBeenCalledWith(
      `${API_BASE}/api/session/session-one/text`,
      expect.objectContaining({
        method: "POST",
        body: '{"text":"I would help keep the park clean."}',
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
});
describe("meeting listener rules", () => {
  it("uses a 0.55 meeting threshold", () => {
    expect(MEETING_THRESHOLD).toBe(0.55);
  });
  it("counts only utterances of at least three words", () => {
    expect(
      qualifyingCount([
        { text: "" },
        { text: "  hello   there " },
        { text: "Three words here" },
        { text: "Four words are here" },
      ]),
    ).toBe(2);
  });
  it("retains only the last 40 scores", () => {
    const lane = appendLane(
      Array.from({ length: 40 }, (_, i) => i / 40),
      0.9,
    );
    expect(lane).toHaveLength(40);
    expect(lane[0]).toBe(0.025);
    expect(lane.at(-1)).toBe(0.9);
  });
  it("replays the specified 17 lines in order", () => {
    expect(replayLines).toHaveLength(17);
    expect(replayLines[0]).toBe("Okay, thanks for coming, everyone. Let's get started.");
    expect(replayLines[15]).toBe(
      "For privacy, the students' voice recordings stay on the device and are never uploaded.",
    );
    expect(replayLines.at(-1)).toBe(
      "Great, that's everything. Let's meet again in two weeks to review the results.",
    );
  });
  it("formats transcript timestamps as mm:ss", () => {
    expect(clock(125.9)).toBe("02:05");
  });
});
