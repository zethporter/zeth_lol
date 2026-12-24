import { createFileRoute } from "@tanstack/react-router";
import { getAuth } from "../../../server/runtime";

const handler = async ({ request }: { request: Request }) =>
  (await getAuth()).handler(request);

export const Route = createFileRoute("/api/auth/$")({
  server: { handlers: { GET: handler, POST: handler } },
});
