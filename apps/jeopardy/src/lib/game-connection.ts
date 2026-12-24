import { Store, useStore } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import {
  CLOSE_NOT_FOUND,
  CLOSE_NOT_HOST,
  type HostMessage,
  type HostView,
  type ScreenView,
  type ServerMessage,
} from "./game";

interface Views {
  host: HostView;
  screen: ScreenView;
}

interface Connection<View> {
  /** reconnecting keeps the last view, so a short drop doesn't blank the game. */
  status: "connecting" | "live" | "reconnecting" | "not-found" | "not-host";
  view: View | null;
  /** Why the last move wasn't allowed. */
  refused: string | null;
}

const PING_EVERY = 20_000;
const MAX_RETRY_DELAY = 10_000;

function openConnection<Role extends keyof Views>(id: string, role: Role) {
  const store = new Store<Connection<Views[Role]>>({
    status: "connecting",
    view: null,
    refused: null,
  });
  const patch = (change: Partial<Connection<Views[Role]>>) =>
    store.setState((state) => ({ ...state, ...change }));

  let socket: WebSocket | undefined;
  let stopped = false;
  let retries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let pingTimer: ReturnType<typeof setInterval> | undefined;

  const stop = () => {
    stopped = true;
    clearTimeout(retryTimer);
    clearInterval(pingTimer);
    socket?.close();
  };

  const connect = () => {
    const url = new URL(`/api/games/${id}/${role}`, window.location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const current = new WebSocket(url);
    socket = current;
    let answered = true;

    current.onopen = () => {
      retries = 0;
      pingTimer = setInterval(() => {
        // A dropped network doesn't always close the socket, so notice the silence.
        if (!answered) return current.close();
        answered = false;
        current.send("ping");
      }, PING_EVERY);
    };
    current.onmessage = ({ data }) => {
      answered = true;
      if (data === "pong") return;
      const message = JSON.parse(data) as ServerMessage<Views[Role]>;
      if (message.type === "deleted") {
        patch({ status: "not-found" });
        stop();
      } else if (message.type === "refused")
        patch({ refused: message.message });
      else patch({ status: "live", view: message.view, refused: null });
    };
    current.onclose = ({ code }) => {
      clearInterval(pingTimer);
      if (stopped) return;
      if (code === CLOSE_NOT_FOUND) return patch({ status: "not-found" });
      if (code === CLOSE_NOT_HOST) return patch({ status: "not-host" });
      patch({ status: store.state.view ? "reconnecting" : "connecting" });
      const delay = Math.min(500 * 2 ** retries++, MAX_RETRY_DELAY);
      retryTimer = setTimeout(connect, delay);
    };
  };
  connect();

  return {
    store,
    send(message: HostMessage) {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
      }
    },
    stop,
  };
}

const idle = new Store<Connection<never>>({
  status: "connecting",
  view: null,
  refused: null,
});

/** The live state of a game, and a way for its host to make moves. */
export function useGame<Role extends keyof Views>(id: string, role: Role) {
  const [connection, setConnection] =
    useState<ReturnType<typeof openConnection<Role>>>();
  useEffect(() => {
    const opened = openConnection(id, role);
    setConnection(opened);
    return opened.stop;
  }, [id, role]);
  const state: Connection<Views[Role]> = useStore(
    (connection?.store ?? idle) as Store<Connection<Views[Role]>>,
    (current) => current,
  );
  return {
    ...state,
    send: (message: HostMessage) => connection?.send(message),
  };
}
