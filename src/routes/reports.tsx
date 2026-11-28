import { createFileRoute } from "@tanstack/react-router";
import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { ReportsPage } from "@/components/oral-practice/reports";
import { meta } from "@/components/oral-practice/shared";
export const Route = createFileRoute("/reports")({
  validateSearch: zodValidator(z.object({ session: z.string().optional() })),
  head: () =>
    meta(
      "Reports",
      "Review oral practice coverage, meeting minutes, transcripts and listener timelines.",
    ),
  component: ReportsRoute,
});
function ReportsRoute() {
  const { session } = Route.useSearch();
  return <ReportsPage session={session} />;
}
