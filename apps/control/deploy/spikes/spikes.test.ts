import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { providers } from "@alchemy.run/cloudflare/Providers";
import * as Test from "@alchemy.run/test/Vitest";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";
import { expect } from "vitest";
import { resolveStage } from "vibestack/alchemy";
import { spikeStack } from "./stack.ts";
import { accountId, artifactsNamespace, artifactsTwin, cloudflareTwin, deployerToken, reposToken } from "./twins.ts";
import { Authenticator } from "./webauthn.ts";

const stage = resolveStage({ mode: "test", cwd: path.resolve(import.meta.dirname, "../..") }).stage;
const artifacts = artifactsTwin();
const cloudflare = cloudflareTwin();
const pushBodyLimit = 1024 * 1024;
const twins = { artifactsUrl: await artifacts.start(), artifactsNamespace, reposToken, cloudflareUrl: await cloudflare.start(), accountId, deployerToken, pushBodyLimit };

const SpikeStack = Alchemy.Stack("ControlSpikes", { providers: providers(), state: Alchemy.localState() }, spikeStack(twins));
const { test, beforeAll, afterAll, deploy, destroy } = Test.make({ providers: providers(), dev: true, sidecar: false, stage });
const stack = beforeAll(deploy(SpikeStack));
afterAll(destroy(SpikeStack));
afterAll(Effect.sync(() => (artifacts.stop(), cloudflare.stop())));

type Jar = Map<string, string>;

const workerUrl = (outputs: { readonly url?: string | undefined } | undefined) => {
  if (!outputs?.url) throw new Error("Missing local workerd URL");
  return outputs.url;
};

const client = (origin: string) => {
  const call = async (pathOrUrl: string, init: RequestInit & { readonly jar?: Jar; readonly json?: unknown; readonly form?: Record<string, string> } = {}) => {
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
  return call;
};

const signUpWithPasskey = async (origin: string, email: string) => {
  const call = client(origin);
  const jar: Jar = new Map();
  expect((await call("/auth/sign-in/magic-link", { jar, json: { email, callbackURL: "/" } })).status).toBe(200);
  const mail = (await (await call(`/spike/mail?email=${encodeURIComponent(email)}`)).json()) as { url: string };
  expect((await call(mail.url, { jar })).status).toBe(302);
  const device = new Authenticator(origin);
  const registerOptions = (await (await call("/auth/passkey/generate-register-options", { jar })).json()) as { challenge: string };
  const registered = await call("/auth/passkey/verify-registration", { jar, json: { response: device.register(registerOptions), name: "MacBook Pro" } });
  expect(registered.status).toBe(200);
  return { call, jar, device };
};

const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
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

let agentToken = "";

test("Work as a team: a person signs up, registers a passkey and signs back in with it, on D1 in workerd (spec/identity/index.md, \"Story: Work as a team\")", Effect.gen(function* () {
  const url = workerUrl(yield* stack);
  yield* Effect.promise(async () => {
    const { call, jar, device } = await signUpWithPasskey(url, "ada@example.com");
    expect((await call("/auth/organization/create", { jar, json: { name: "Acme", slug: "acme" } })).status).toBe(200);
    expect((await call("/auth/sign-out", { jar, json: {} })).status).toBe(200);
    const fresh: Jar = new Map();
    const loginOptions = (await (await call("/auth/passkey/generate-authenticate-options", { jar: fresh })).json()) as { challenge: string };
    expect((await call("/auth/passkey/verify-authentication", { jar: fresh, json: { response: device.assert(loginOptions) } })).status).toBe(200);
    const session = (await (await call("/auth/get-session", { jar: fresh })).json()) as { user: { email: string } };
    const orgs = (await (await call("/auth/organization/list", { jar: fresh })).json()) as Array<{ slug: string }>;
    expect({ email: session.user.email, orgs: orgs.map((org) => org.slug) }).toEqual({ email: "ada@example.com", orgs: ["acme"] });
  });
}));

test("Connect the agent I already use: an MCP client discovers, registers itself and gets a token for /mcp; the CLI gets one by device code (spec/handoff/index.md, \"Story: Connect the agent I already use\")", Effect.gen(function* () {
  const url = workerUrl(yield* stack);
  yield* Effect.promise(async () => {
    const { call, jar } = await signUpWithPasskey(url, "grace@example.com");
    const resource = `${url}/mcp`;
    const listTools = { jsonrpc: "2.0", id: 1, method: "tools/list" };

    const challenge = await call("/mcp", { json: listTools });
    expect(challenge.status).toBe(401);
    const resourceMetadataUrl = challenge.headers.get("www-authenticate")?.match(/resource_metadata="([^"]+)"/)?.[1];
    const resourceMetadata = (await (await call(resourceMetadataUrl!)).json()) as { resource: string; authorization_servers: string[] };
    expect(resourceMetadata).toMatchObject({ resource, authorization_servers: [`${url}/auth`] });
    const issuer = new URL(resourceMetadata.authorization_servers[0]!);
    const metadataResponse = await call(`/.well-known/oauth-authorization-server${issuer.pathname}`);
    expect(metadataResponse.status).toBe(200);
    const metadata = (await metadataResponse.json()) as { issuer: string; registration_endpoint: string; authorization_endpoint: string; token_endpoint: string; code_challenge_methods_supported: string[] };
    expect(metadata).toMatchObject({ issuer: issuer.href.replace(/\/$/, ""), code_challenge_methods_supported: expect.arrayContaining(["S256"]) });

    const redirectUri = "http://127.0.0.1:33418/callback";
    const registration = await call(metadata.registration_endpoint, { json: { client_name: "Claude Code", redirect_uris: [redirectUri], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] } });
    expect(registration.status).toBe(201);
    const claude = (await registration.json()) as { client_id: string };

    const { verifier, challenge: codeChallenge } = pkce();
    const authorize = new URL(metadata.authorization_endpoint);
    for (const [name, value] of Object.entries({ response_type: "code", client_id: claude.client_id, redirect_uri: redirectUri, scope: "openid offline_access mcp", state: "s1", code_challenge: codeChallenge, code_challenge_method: "S256", resource })) authorize.searchParams.set(name, value);
    const toConsent = (await (await call(authorize.href, { jar })).json()) as { redirect: boolean; url: string };
    const consentPage = new URL(toConsent.url, url);
    expect(consentPage.pathname).toBe("/signin/consent");
    const consent = (await (await call("/auth/oauth2/consent", { jar, json: { accept: true, oauth_query: consentPage.search.slice(1) } })).json()) as { url: string };
    const code = new URL(consent.url).searchParams.get("code")!;
    const tokenResponse = await call(metadata.token_endpoint, { form: { grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: claude.client_id, code_verifier: verifier, resource } });
    expect(tokenResponse.status).toBe(200);
    const claudeToken = (await tokenResponse.json()) as { access_token: string; token_type: string };
    const tools = await call("/mcp", { json: listTools, headers: { authorization: `Bearer ${claudeToken.access_token}` } });
    expect({ status: tools.status, body: await tools.json() }).toEqual({ status: 200, body: { jsonrpc: "2.0", id: 1, result: { tools: [] } } });

    const cli = (await (await call(metadata.registration_endpoint, { json: { client_name: "vibecloud", redirect_uris: [redirectUri], token_endpoint_auth_method: "none", grant_types: ["urn:ietf:params:oauth:grant-type:device_code"], response_types: [] } })).json()) as { client_id: string };
    const deviceCodeResponse = await call("/auth/device/code", { form: { client_id: cli.client_id, scope: "openid offline_access mcp", resource } });
    expect(deviceCodeResponse.status).toBe(200);
    const deviceCode = (await deviceCodeResponse.json()) as { device_code: string; user_code: string; verification_uri: string; verification_uri_complete: string };
    expect(new URL(deviceCode.verification_uri_complete).pathname).toBe("/signin");
    expect((await call(`/auth/device?user_code=${deviceCode.user_code}`, { jar })).status).toBe(200);
    expect((await call("/auth/device/approve", { jar, json: { userCode: deviceCode.user_code } })).status).toBe(200);
    const deviceToken = await call(metadata.token_endpoint, { form: { grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: deviceCode.device_code, client_id: cli.client_id, resource } });
    expect(deviceToken.status).toBe(200);
    agentToken = ((await deviceToken.json()) as { access_token: string }).access_token;
    expect((await call("/mcp", { json: listTools, headers: { authorization: `Bearer ${agentToken}` } })).status).toBe(200);
  });
}));

test("Preview every change: the platform uploads a tenant Worker with assets and a Durable Object class to the dispatch namespace (spec/hosting/index.md, \"Story: Preview every change\")", Effect.gen(function* () {
  const url = workerUrl(yield* stack);
  yield* Effect.promise(async () => {
    const call = client(url);
    const first = await call("/spike/preview", { json: { project: "shop", thread: "7" } });
    expect({ status: first.status, body: await first.json() }).toMatchObject({ status: 200, body: { ok: true, result: { id: "shop-t7", has_assets: true } } });
    const uploaded = cloudflare.script("previews-test", "shop-t7");
    expect({ classes: uploaded?.classes, bindings: uploaded?.bindings, assets: Object.keys(uploaded?.assets ?? {}).sort(), tags: uploaded?.tags }).toEqual({
      classes: ["TenantState"],
      bindings: [{ type: "durable_object_namespace", name: "STATE", class_name: "TenantState" }, { type: "assets", name: "ASSETS" }],
      assets: ["/app.js", "/index.html"],
      tags: ["project:shop", "thread:7"],
    });
    expect((await call("/spike/preview", { json: { project: "shop", thread: "8" } })).status).toBe(200);
    expect(cloudflare.calls().map((recorded) => `${recorded.method} ${recorded.path.split("/").slice(-2).join("/")} ${recorded.status}`)).toEqual([
      "POST shop-t7/assets-upload-session 200",
      "POST assets/upload 201",
      "PUT scripts/shop-t7 200",
      "POST shop-t8/assets-upload-session 200",
      "PUT scripts/shop-t8 200",
    ]);
  });
}));

test("Start a project from a prompt: a push through the git edge reaches the repository and delivers repo.pushed once; a push over the body limit takes the direct path (spec/projects/index.md, \"Story: Start a project from a prompt\")", Effect.gen(function* () {
  const url = workerUrl(yield* stack);
  yield* Effect.promise(async () => {
    expect(agentToken).not.toBe("");
    const call = client(url);
    const created = await fetch(`${twins.artifactsUrl}/client/v4/accounts/${accountId}/artifacts/namespaces/${artifactsNamespace}/repos`, { method: "POST", headers: { authorization: `Bearer ${reposToken}`, "content-type": "application/json" }, body: JSON.stringify({ name: "acme--shop" }) });
    expect(created.status).toBe(201);
    const home = mkdtempSync(path.join(tmpdir(), "vc-push-home-"));
    const work = mkdtempSync(path.join(tmpdir(), "vc-push-work-"));
    try {
      writeFileSync(path.join(home, ".gitconfig"), "[credential]\n\thelper =\n");
      const git = (...args: string[]) => run("git", args, work, home);
      const edge = new URL(`${url}/git/acme/shop.git`);
      const authed = new URL(edge);
      authed.username = "x";
      authed.password = agentToken;

      await git("init", "--quiet", "--initial-branch=main");
      writeFileSync(path.join(work, "README.md"), "shop\n");
      await git("add", ".");
      await git("commit", "--quiet", "-m", "first");
      const first = (await git("rev-parse", "HEAD")).stdout.trim();

      expect((await git("ls-remote", edge.href)).status).not.toBe(0);
      const pushed = await git("push", authed.href, "HEAD:refs/heads/t1");
      expect(pushed).toMatchObject({ status: 0 });
      expect(artifacts.refsOf("acme--shop")).toBe(`refs/heads/t1 ${first}`);

      writeFileSync(path.join(work, "big.bin"), randomBytes(2 * pushBodyLimit));
      await git("add", ".");
      await git("commit", "--quiet", "-m", "big");
      const big = (await git("rev-parse", "HEAD")).stdout.trim();
      const refused = await git("push", authed.href, "HEAD:refs/heads/t2");
      expect(refused.status).not.toBe(0);
      expect(refused.stderr).toContain("413");
      expect(artifacts.refsOf("acme--shop")).toBe(`refs/heads/t1 ${first}`);

      const direct = (await (await call("/spike/repo-token", { json: { org: "acme", project: "shop" }, headers: { authorization: `Bearer ${agentToken}` } })).json()) as { remote: string; token: string };
      const remote = new URL(direct.remote);
      remote.username = "x";
      remote.password = direct.token;
      expect((await git("push", remote.href, "HEAD:refs/heads/t2")).status).toBe(0);
      const report = { org: "acme", project: "shop", ref: "refs/heads/t2", sha: big };
      const reported = await Promise.all([report, report].map(async (json) => (await call("/spike/pushed", { json, headers: { authorization: `Bearer ${agentToken}` } })).json()));
      expect(reported.map((answer) => (answer as { delivered: boolean }).delivered).sort()).toEqual([false, true]);
      expect((await call("/spike/pushed", { json: { ...report, sha: first }, headers: { authorization: `Bearer ${agentToken}` } })).status).toBe(409);
      expect((await call("/spike/pushed", { json: report })).status).toBe(401);
      expect((await call("/spike/repo-token", { json: { org: "..", project: "shop" }, headers: { authorization: `Bearer ${agentToken}` } })).status).toBe(400);
      expect((await call("/spike/pushed", { json: report, headers: { authorization: `Basic ${btoa("x:not-a-token")}` } })).status).toBe(401);

      expect(await (await call("/spike/pushes")).json()).toEqual([
        { id: `repo:shop:${first}`, project: "shop", thread: "t1", sha: first, via: "edge" },
        { id: `repo:shop:${big}`, project: "shop", thread: "t2", sha: big, via: "direct" },
      ]);
    } finally {
      rmSync(home, { recursive: true, force: true });
      rmSync(work, { recursive: true, force: true });
    }
  });
}));
