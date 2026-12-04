import { DurableObject } from "cloudflare:workers";
import { requireMcpAuth } from "@better-auth/mcp";
import { getMigrations } from "better-auth/db/migration";
import { runPromise } from "effect/Effect";
import { makeAuth, mcpResource, type Auth } from "../../src/auth.vibe";
import { confirmPushed, proxyGit, repoToken, type Pushed, type RepoHost, type RepoRef } from "./git.ts";
import { uploadPreview, type TenantBundle } from "./preview.ts";
import type { SpikeEnv } from "./stack.ts";

export class PushLedger extends DurableObject {
  record(pushed: Pushed) {
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS pushed (id TEXT PRIMARY KEY, project TEXT, thread TEXT, sha TEXT, via TEXT)");
    const inserted = this.ctx.storage.sql.exec("INSERT OR IGNORE INTO pushed (id, project, thread, sha, via) VALUES (?, ?, ?, ?, ?)", pushed.id, pushed.project, pushed.thread, pushed.sha, pushed.via).rowsWritten;
    return { delivered: inserted > 0 };
  }

  list() {
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS pushed (id TEXT PRIMARY KEY, project TEXT, thread TEXT, sha TEXT, via TEXT)");
    return this.ctx.storage.sql.exec<Pushed>("SELECT id, project, thread, sha, via FROM pushed ORDER BY rowid").toArray();
  }
}

const tenant: TenantBundle = {
  mainModule: "worker.js",
  code: [
    'import { DurableObject } from "cloudflare:workers";',
    "export class TenantState extends DurableObject { async hit() { const n = ((await this.ctx.storage.get(\"n\")) ?? 0) + 1; await this.ctx.storage.put(\"n\", n); return n; } }",
    "export default { async fetch(request, env) { if (new URL(request.url).pathname === \"/api/hits\") return Response.json({ hits: await env.STATE.get(env.STATE.idFromName(\"app\")).hit() }); return env.ASSETS.fetch(request); } };",
  ].join("\n"),
  durableObjects: [{ binding: "STATE", className: "TenantState" }],
  assets: { "/index.html": "<!doctype html><title>preview</title><script src=\"/app.js\"></script>", "/app.js": "fetch('/api/hits')" },
};

let ready: Promise<Auth> | undefined;

const authFor = (env: SpikeEnv, origin: string) =>
  (ready ??= runPromise(
    makeAuth({
      database: env.DB,
      origin,
      secret: env.AUTH_SECRET,
      sendMagicLink: async ({ email, url }) => {
        await env.DB.prepare("INSERT INTO spike_mail (email, url) VALUES (?, ?)").bind(email, url).run();
      },
    }),
  ).then(async (auth) => {
    await env.DB.exec("CREATE TABLE IF NOT EXISTS spike_mail (email TEXT, url TEXT)");
    await (await getMigrations(auth.options)).runMigrations();
    return auth;
  }).catch((error: unknown) => {
    ready = undefined;
    throw error;
  }));

const repoHost = (env: SpikeEnv): RepoHost => ({ apiUrl: env.ARTIFACTS_URL, accountId: env.CF_ACCOUNT_ID, namespace: env.ARTIFACTS_NAMESPACE, token: env.ARTIFACTS_TOKEN });
const ledger = (env: SpikeEnv) => env.PUSHES.get(env.PUSHES.idFromName("project"));

const credentialOf = (request: Request) => {
  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Bearer ")) return header.slice(7);
  if (!header.startsWith("Basic ")) return undefined;
  const decoded = /^[A-Za-z0-9+/]+={0,2}$/.test(header.slice(6)) ? atob(header.slice(6)) : "";
  return decoded.split(":").slice(1).join(":") || undefined;
};

const asAgent = (auth: Auth, origin: string, request: Request, handler: (subject: string) => Promise<Response>) => {
  const token = credentialOf(request);
  if (!token) return Promise.resolve(new Response("sign in with a VibeCloud token\n", { status: 401, headers: { "www-authenticate": 'Basic realm="VibeCloud"' } }));
  const bearer = new Request(request.url, { method: "GET", headers: { authorization: `Bearer ${token}` } });
  return requireMcpAuth(auth, (_verified, claims) => handler(String(claims.sub)), { resource: mcpResource(origin) })(bearer);
};

const slug = /^[a-z0-9-]+$/;
const gitRoute = /^\/git\/([a-z0-9-]+)\/([a-z0-9-]+)\.git(\/.*)$/;

const repoRequestOf = async (request: Request) => {
  const body: unknown = await request.clone().json().catch(() => undefined);
  if (typeof body !== "object" || body === null) return undefined;
  const { org, project, ref, sha } = body as Record<string, unknown>;
  if (typeof org !== "string" || typeof project !== "string" || !slug.test(org) || !slug.test(project)) return undefined;
  return { org, project, ref: typeof ref === "string" ? ref : "", sha: typeof sha === "string" ? sha : "" };
};

const badRequest = () => Response.json({ error: "name an org and a project" }, { status: 400 });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const auth = await authFor(env, url.origin);
    if (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/.well-known/")) return auth.handler(request);
    if (url.pathname === "/mcp") {
      return requireMcpAuth(auth, async (_request, claims) => {
        const call = (await request.json()) as { readonly id: number; readonly method: string };
        return Response.json({ jsonrpc: "2.0", id: call.id, result: call.method === "tools/list" ? { tools: [] } : { subject: claims.sub, scope: claims.scope } });
      }, { resource: mcpResource(url.origin) })(request);
    }
    if (url.pathname === "/spike/mail") {
      const mail = await env.DB.prepare("SELECT url FROM spike_mail WHERE email = ? ORDER BY rowid DESC LIMIT 1").bind(url.searchParams.get("email")).first<{ url: string }>();
      return Response.json(mail);
    }
    const git = url.pathname.match(gitRoute);
    if (git) {
      const repo: RepoRef = { org: git[1]!, project: git[2]! };
      return asAgent(auth, url.origin, request, () => proxyGit(request, repoHost(env), repo, git[3]!, Number(env.PUSH_BODY_LIMIT), (pushed) => ledger(env).record(pushed)));
    }
    if (url.pathname === "/spike/repo-token" && request.method === "POST") {
      return asAgent(auth, url.origin, request, async () => {
        const repo = await repoRequestOf(request);
        return repo ? Response.json(await repoToken(repoHost(env), repo)) : badRequest();
      });
    }
    if (url.pathname === "/spike/pushed" && request.method === "POST") {
      return asAgent(auth, url.origin, request, async () => {
        const body = await repoRequestOf(request);
        if (!body) return badRequest();
        const pushed = await confirmPushed(repoHost(env), body, body.ref, body.sha);
        return pushed ? Response.json(await ledger(env).record(pushed)) : Response.json({ error: "that ref does not point at that commit" }, { status: 409 });
      });
    }
    if (url.pathname === "/spike/pushes") return Response.json(await ledger(env).list());
    if (url.pathname === "/spike/preview" && request.method === "POST") {
      const { project, thread } = (await request.json()) as { readonly project: string; readonly thread: string };
      const uploaded = await uploadPreview({ apiUrl: env.CF_API_URL, accountId: env.CF_ACCOUNT_ID, token: env.CF_DEPLOYER_TOKEN, namespace: env.PREVIEWS_NAMESPACE }, `${project}-t${thread}`, tenant, [`project:${project}`, `thread:${thread}`]).then(
        (result) => ({ ok: true, result }),
        (error: unknown) => ({ ok: false, error: String(error) }),
      );
      return Response.json(uploaded, { status: uploaded.ok ? 200 : 502 });
    }
    return Response.json({ error: "not found" }, { status: 404 });
  },
} satisfies ExportedHandler<SpikeEnv>;
