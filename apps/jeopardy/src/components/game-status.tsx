/** Shown in place of a game that has no state to draw. */
export function GameStatus({
  status,
}: {
  status: "connecting" | "live" | "reconnecting" | "not-found" | "not-host";
}) {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center text-2xl font-bold">
      <p role="status">
        {status === "not-found"
          ? "This game doesn't exist any more."
          : status === "not-host"
            ? "Only this game's host can manage it."
            : "Connecting to the game…"}
      </p>
    </main>
  );
}

export function Reconnecting() {
  return (
    <p
      role="status"
      className="fixed top-3 left-1/2 z-10 -translate-x-1/2 rounded-md bg-destructive px-4 py-2 font-semibold text-background"
    >
      Connection lost. Reconnecting…
    </p>
  );
}
