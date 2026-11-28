import { createFileRoute } from "@tanstack/react-router";
import { PracticePage } from "@/components/oral-practice/practice";
import { meta } from "@/components/oral-practice/shared";
export const Route = createFileRoute("/")({
  head: () =>
    meta(
      "Practise",
      "Build confidence for Singapore PSLE English oral with private, local speaking practice.",
    ),
  component: PracticePage,
});
