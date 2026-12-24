/**
 * Where to go after signing in. Only our own hosts are allowed, so a link to
 * the login page can't be used to send people to another site.
 */
export function safeRedirect(
  target: string | undefined,
  { baseURL, cookieDomain }: { baseURL: string; cookieDomain: string },
) {
  const home = new URL("/", baseURL);
  if (!target) return home.href;
  if (!URL.canParse(target, baseURL)) return home.href;
  const url = new URL(target, baseURL);
  const allowed = cookieDomain
    ? url.protocol === "https:" &&
      (url.hostname === cookieDomain ||
        url.hostname.endsWith(`.${cookieDomain}`))
    : url.protocol === "http:" && url.hostname === "localhost";
  return allowed ? url.href : home.href;
}
