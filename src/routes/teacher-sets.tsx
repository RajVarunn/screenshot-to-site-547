import { createFileRoute } from "@tanstack/react-router";
import { TeacherPage } from "@/components/oral-practice/teacher";
import { meta } from "@/components/oral-practice/shared";
export const Route = createFileRoute("/teacher-sets")({
  head: () =>
    meta(
      "Teacher sets",
      "Create picture and video stimuli, define speaking points and check sample answers.",
    ),
  component: TeacherPage,
});
