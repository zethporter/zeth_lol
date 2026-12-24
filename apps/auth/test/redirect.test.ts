import { expect, test } from "bun:test";
import { safeRedirect } from "../src/lib/redirect";

const live = { baseURL: "https://auth.zeth.lol", cookieDomain: "zeth.lol" };
const home = "https://auth.zeth.lol/";

test.each([
  [undefined, home],
  ["/invites", "https://auth.zeth.lol/invites"],
  ["https://jeopardy.zeth.lol/boards", "https://jeopardy.zeth.lol/boards"],
  ["https://zeth.lol/", "https://zeth.lol/"],
  ["https://evilzeth.lol/", home],
  ["https://zeth.lol.evil.com/", home],
  ["//evil.com", home],
  ["http://jeopardy.zeth.lol/", home],
  ["javascript:alert(1)", home],
])("%p goes to %p", (target, expected) => {
  expect(safeRedirect(target, live)).toBe(expected);
});

test("local development allows other localhost ports only", () => {
  const local = { baseURL: "http://localhost:3002", cookieDomain: "" };
  expect(safeRedirect("http://localhost:3001/x", local)).toBe(
    "http://localhost:3001/x",
  );
  expect(safeRedirect("https://zeth.lol", local)).toBe(
    "http://localhost:3002/",
  );
});
