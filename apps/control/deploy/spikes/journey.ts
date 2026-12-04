import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect } from "vitest";
import { Authenticator } from "./webauthn.ts";

export type Jar = Map<string, string>;
export type Call = ReturnType<typeof client>;

export const client = (origin: string) => async (pathOrUrl: string, init: RequestInit & { readonly jar?: Jar; readonly json?: unknown; readonly form?: Record<string, string> } = {}) => {
  const { jar, json, form, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("origin", origin);
  if (jar?.size) headers.set("cookie", [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
  if (json !== undefined) headers.set("content-type", "application/json");
  const body = json !== undefined ? JSON.stringify(json) : form ? new URLSearchParams(form) : rest.body;
  const response = await fetch(new URL(pathOrUrl, origin), { ...rest, method: rest.method ?? (body ? "POST" : "GET"), headers, body, redirect: "manual" });
  for (const cookie of response.headers.getSetCookie()) {
    const [pair] = cookie.split(";");
    const name = pair!.slice(0, pair!.indexOf("="));
    const value = pair!.slice(pair!.indexOf("=") + 1);
    if (value === "" || /max-age=0/i.test(cookie)) jar?.delete(name);
    else jar?.set(name, value);
  }
  return response;
};

export const signUpWithPasskey = async (origin: string, operator: string, email: string) => {
  const call = client(origin);
  const jar: Jar = new Map();
  expect((await call("/auth/sign-in/magic-link", { jar, json: { email, callbackURL: "/" } })).status).toBe(200);
  const mail = (await (await call(`/spike/mail?email=${encodeURIComponent(email)}`, { headers: { authorization: `Bearer ${operator}` } })).json()) as { url: string };
  expect((await call(mail.url, { jar })).status).toBe(302);
  const device = new Authenticator(origin);
  const registerOptions = (await (await call("/auth/passkey/generate-register-options", { jar })).json()) as { challenge: string };
  const registered = await call("/auth/passkey/verify-registration", { jar, json: { response: device.register(registerOptions), name: "MacBook Pro" } });
  expect(registered.status).toBe(200);
  return { call, jar, device };
};

export const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

export const deviceToken = async (origin: string, call: Call, jar: Jar) => {
  const metadata = (await (await call("/.well-known/oauth-authorization-server/auth")).json()) as { registration_endpoint: string; token_endpoint: string };
  const resource = `${origin}/mcp`;
  const cli = (await (await call(metadata.registration_endpoint, { json: { client_name: "vibecloud", redirect_uris: ["http://127.0.0.1:33418/callback"], token_endpoint_auth_method: "none", grant_types: ["urn:ietf:params:oauth:grant-type:device_code"], response_types: [] } })).json()) as { client_id: string };
  const deviceCodeResponse = await call("/auth/device/code", { form: { client_id: cli.client_id, scope: "openid offline_access mcp", resource } });
  expect(deviceCodeResponse.status).toBe(200);
  const deviceCode = (await deviceCodeResponse.json()) as { device_code: string; user_code: string; verification_uri_complete: string };
  expect(new URL(deviceCode.verification_uri_complete).pathname).toBe("/signin");
  expect((await call(`/auth/device?user_code=${deviceCode.user_code}`, { jar })).status).toBe(200);
  expect((await call("/auth/device/approve", { jar, json: { userCode: deviceCode.user_code } })).status).toBe(200);
  const token = await call(metadata.token_endpoint, { form: { grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: deviceCode.device_code, client_id: cli.client_id, resource } });
  expect(token.status).toBe(200);
  return ((await token.json()) as { access_token: string }).access_token;
};

export const memberWithAgent = async (origin: string, operator: string, email: string, org: string) => {
  const { call, jar } = await signUpWithPasskey(origin, operator, email);
  const created = await call("/auth/organization/create", { jar, json: { name: org, slug: org } });
  expect(created.status).toBe(200);
  const { id } = (await created.json()) as { id: string };
  return { call, jar, orgId: id, token: await deviceToken(origin, call, jar) };
};

const run = (command: string, args: ReadonlyArray<string>, cwd: string, home: string) =>
  new Promise<{ status: number; stdout: string; stderr: string }>((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env: { PATH: process.env.PATH, HOME: home, GIT_CONFIG_GLOBAL: path.join(home, ".gitconfig"), GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GIT_AUTHOR_NAME: "Ada", GIT_AUTHOR_EMAIL: "ada@example.com", GIT_COMMITTER_NAME: "Ada", GIT_COMMITTER_EMAIL: "ada@example.com" },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk; });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk; });
    child.on("close", (status) => resolve({ status: status ?? -1, stdout, stderr }));
  });

export const workTree = async <A>(use: (tree: { readonly dir: string; readonly git: (...args: string[]) => ReturnType<typeof run> }) => Promise<A>) => {
  const home = mkdtempSync(path.join(tmpdir(), "vc-push-home-"));
  const dir = mkdtempSync(path.join(tmpdir(), "vc-push-work-"));
  try {
    writeFileSync(path.join(home, ".gitconfig"), "[credential]\n\thelper =\n");
    const git = (...args: string[]) => run("git", args, dir, home);
    await git("init", "--quiet", "--initial-branch=main");
    return await use({ dir, git });
  } finally {
    rmSync(home, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
};

export const withPassword = (remote: string, token: string) => {
  const url = new URL(remote);
  url.username = "x";
  url.password = token;
  return url.href;
};
