const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$|^\[[0-9a-f:.]+\](:\d{1,5})?$/i;

/**
 * Trusts the address the browser actually used to reach the app: the domain behind Nginx
 * (which forwards `Host $host`) or the server IP and port when WEB_BIND_ADDRESS opens it directly.
 * Without this, better-auth trusts only BETTER_AUTH_URL and answers 403 to every cookie-bearing
 * POST from any other address, so Keluar dari Sesi silently kept the session alive.
 *
 * A cross-site page still fails: its Origin never matches the Host the browser sent to us.
 */
export function requestHostOrigins(request?: Request): string[] {
  const host = request?.headers.get("host")?.trim();
  if (!host || !HOST_PATTERN.test(host)) return [];
  return [`http://${host}`, `https://${host}`];
}
