import { env, exports } from "cloudflare:workers";
import handler from "@tanstack/react-start/server-entry";
import { getUser } from "@zeth/auth";
import { Effect } from "effect";

export { Game } from "./server/game-object";

const SOCKET = /^\/api\/games\/([\w-]{1,64})\/(host|screen|player)$/;

/** Passes a live connection to its game, once a host's login is checked. */
async function connect(request: Request, id: string, role: string) {
  if (request.headers.get("upgrade") !== "websocket") {
    return new Response("Expected a WebSocket", { status: 426 });
  }
  const url = new URL("https://game/");
  url.searchParams.set("role", role);
  if (role === "host") {
    // Browsers send cookies with sockets opened by other sites, so check who's asking.
    if (request.headers.get("origin") !== env.APP_URL) {
      return new Response(null, { status: 403 });
    }
    const user = await Effect.runPromise(
      getUser(env.AUTH_URL, request.headers),
    );
    url.searchParams.set("user", user?.id ?? "");
  }
  return exports.Game.getByName(id).fetch(new Request(url, request));
}

export default {
  fetch(request: Request) {
    const socket = SOCKET.exec(new URL(request.url).pathname);
    return socket?.[1] && socket[2]
      ? connect(request, socket[1], socket[2])
      : handler.fetch(request);
  },
};
