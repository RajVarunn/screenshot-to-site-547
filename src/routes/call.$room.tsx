import { createFileRoute } from "@tanstack/react-router";
import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { CallPage } from "@/components/oral-practice/call";
import { meta } from "@/components/oral-practice/shared";
export const Route = createFileRoute("/call/$room")({
  validateSearch: zodValidator(z.object({ t: z.string().optional() })),
  head: () => meta("Live call", "A live call with meeting moments flagged as you talk."),
  component: CallRoute,
});
function CallRoute() {
  const { room } = Route.useParams();
  const { t } = Route.useSearch();
  return <CallPage room={room} token={t ?? ""} />;
}
