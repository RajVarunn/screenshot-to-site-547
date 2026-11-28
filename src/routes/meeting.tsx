import { createFileRoute } from "@tanstack/react-router";
import { MeetingPage } from "@/components/oral-practice/meeting";
import { meta } from "@/components/oral-practice/shared";
export const Route = createFileRoute("/meeting")({
  head: () =>
    meta(
      "Meeting",
      "Listen locally for decisions, actions and meaningful moments in your meetings.",
    ),
  component: MeetingPage,
});
