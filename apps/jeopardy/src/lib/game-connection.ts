import { Store, useStore } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import {
  type Buzz,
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
  player: ScreenView;
}

interface Messages {
  host: HostMessage;
  screen: never;
  player: Buzz;
}

interface Connection<View> {
  /** reconnecting keeps the last view, so a short drop doesn't blank the game. */
  status: "connecting" | "live" | "reconnecting" | "not-found" | "not-host";
  view: View | null;
  /** Why the last move wasn't allowed. */
  refused: string | null;
}

const PING_EVERY = 20_000;
const WAKE_TIMEOUT = 2_000;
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
  let wakeTimer: ReturnType<typeof setTimeout> | undefined;
  let answered = true;

  const stop = () => {
    stopped = true;
    clearTimeout(retryTimer);
    clearInterval(pingTimer);
    clearTimeout(wakeTimer);
    document.removeEventListener("visibilitychange", wake);
    socket?.close();
  };

  const connect = () => {
    clearTimeout(retryTimer);
    const url = new URL(`/api/games/${id}/${role}`, window.location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const current = new WebSocket(url);
    socket = current;
    answered = true;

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
      // A replaced socket can report its close late.
      if (stopped || socket !== current) return;
      clearInterval(pingTimer);
      if (code === CLOSE_NOT_FOUND) return patch({ status: "not-found" });
      if (code === CLOSE_NOT_HOST) return patch({ status: "not-host" });
      patch({ status: store.state.view ? "reconnecting" : "connecting" });
      const delay = Math.min(500 * 2 ** retries++, MAX_RETRY_DELAY);
      retryTimer = setTimeout(connect, delay);
    };
  };

  /** A phone that slept can hold a dead socket, so check it as soon as it's back. */
  const wake = () => {
    if (document.visibilityState !== "visible") return;
    if (socket?.readyState === WebSocket.CONNECTING) return;
    if (socket?.readyState !== WebSocket.OPEN) {
      if (store.state.status === "reconnecting") connect();
      return;
    }
    const sleeper = socket;
    answered = false;
    sleeper.send("ping");
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(() => {
      if (answered || stopped || socket !== sleeper) return;
      clearInterval(pingTimer);
      sleeper.close();
      patch({ status: "reconnecting" });
      connect();
    }, WAKE_TIMEOUT);
  };
  document.addEventListener("visibilitychange", wake);
  connect();

  return {
    store,
    send(message: Messages[Role]) {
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

/** The live state of a game, and a way to make moves in it. */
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
    send: (message: Messages[Role]) => connection?.send(message),
  };
}
