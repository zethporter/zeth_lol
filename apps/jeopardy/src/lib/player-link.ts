/** Where phones join. `bun run dev --phones` sets an address they can reach. */
export const playerLink = (id: string) =>
  new URL(
    `/games/${id}/play`,
    import.meta.env.VITE_PLAYER_ORIGIN || window.location.origin,
  ).href;
