/** Every app listed on the landing page. Add new ones here. */
export const apps = [
  {
    name: "Jeopardy",
    description: "Build a board, split into teams and host the game.",
    url: import.meta.env.DEV
      ? "http://localhost:3001"
      : "https://jeopardy.zeth.lol",
  },
];
