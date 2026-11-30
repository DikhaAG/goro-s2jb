import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { requestHostOrigins } from "@/server/session/requestOrigin";

// better-auth skips its origin check under NODE_ENV=test, so these instances turn it back on to
// reproduce production: BETTER_AUTH_URL names one address while users open the app from another.
function buildAuth(trustedOrigins?: typeof requestHostOrigins) {
  return betterAuth({
    baseURL: "http://localhost:3000",
    secret: "test-secret-test-secret-test-secret-123",
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    emailAndPassword: { enabled: true },
    trustedOrigins,
    advanced: { disableOriginCheck: false },
  });
}

async function signedInCookie(auth: ReturnType<typeof buildAuth>): Promise<string> {
  const res = await auth.api.signUpEmail({
    body: { email: "petugas@goro.test", password: "rahasia-123456", name: "Petugas" },
    asResponse: true,
  });
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

function signOutRequest(host: string, origin: string, cookie: string): Request {
  return new Request(`http://${host}/api/auth/sign-out`, {
    method: "POST",
    headers: { host, origin, cookie, "content-type": "application/json" },
    body: "{}",
  });
}

describe("Keluar dari Sesi from the address the browser actually used", () => {
  it("is rejected when only BETTER_AUTH_URL is trusted (the production bug)", async () => {
    const auth = buildAuth();
    const cookie = await signedInCookie(auth);
    const res = await auth.handler(signOutRequest("goro.co.id", "http://goro.co.id", cookie));
    expect(res.status).toBe(403);
  });

  it.each([
    ["goro.co.id", "http://goro.co.id"],
    ["goro.co.id", "https://goro.co.id"],
    ["103.79.237.38:3020", "http://103.79.237.38:3020"],
  ])("signs out when the page was opened at %s", async (host, origin) => {
    const auth = buildAuth(requestHostOrigins);
    const cookie = await signedInCookie(auth);
    const res = await auth.handler(signOutRequest(host, origin, cookie));
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().join(";")).toMatch(/session_token=;/);
  });

  it("still blocks a cross-site sign-out (CSRF)", async () => {
    const auth = buildAuth(requestHostOrigins);
    const cookie = await signedInCookie(auth);
    const res = await auth.handler(signOutRequest("goro.co.id", "https://evil.example", cookie));
    expect(res.status).toBe(403);
  });
});

describe("requestHostOrigins", () => {
  it("returns nothing without a request or a usable Host", () => {
    expect(requestHostOrigins()).toEqual([]);
    expect(requestHostOrigins(new Request("http://x/", { headers: { host: "*.evil" } }))).toEqual([]);
  });
});
