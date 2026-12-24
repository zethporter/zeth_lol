import { afterEach, expect, spyOn, test } from "bun:test";
import { Effect } from "effect";
import { getUser, loginUrl } from "../src";

const AUTH = "https://auth.zeth.lol";
const user = { id: "1", name: "Zeth", email: "z@example.com" };
const fetchSpy = spyOn(globalThis, "fetch");
afterEach(() => fetchSpy.mockReset());

const answer = (body: unknown, status = 200) =>
  fetchSpy.mockResolvedValue(Response.json(body, { status }));
const ask = () =>
  Effect.runPromise(getUser(AUTH, new Headers({ cookie: "session=abc" })));

test("returns the signed-in user", async () => {
  answer({ session: {}, user });
  expect(await ask()).toEqual(user);
});

test("returns null when the login has ended", async () => {
  answer(null);
  expect(await ask()).toBeNull();
});

test("doesn't call the auth app without a cookie", async () => {
  expect(await Effect.runPromise(getUser(AUTH, new Headers()))).toBeNull();
  expect(fetchSpy).not.toHaveBeenCalled();
});

test("fails when the auth app is down", async () => {
  answer({}, 500);
  await expect(ask()).rejects.toThrow();
});

test("builds a login link that comes back", () => {
  expect(loginUrl(AUTH, "https://jeopardy.zeth.lol/")).toBe(
    "https://auth.zeth.lol/login?redirect=https%3A%2F%2Fjeopardy.zeth.lol%2F",
  );
});
