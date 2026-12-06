import type { TenantBundle } from "./preview.ts";

export const tenant: TenantBundle = {
  mainModule: "worker.js",
  code: [
    'import { DurableObject } from "cloudflare:workers";',
    "export class TenantState extends DurableObject { async hit() { const n = ((await this.ctx.storage.get(\"n\")) ?? 0) + 1; await this.ctx.storage.put(\"n\", n); return n; } }",
    "export default { async fetch(request, env) { if (new URL(request.url).pathname === \"/api/hits\") return Response.json({ hits: await env.STATE.get(env.STATE.idFromName(\"app\")).hit() }); return env.ASSETS.fetch(request); } };",
  ].join("\n"),
  durableObjects: [{ binding: "STATE", className: "TenantState" }],
  migrations: [{ tag: "v1", new_sqlite_classes: ["TenantState"] }],
  assets: { "/index.html": "<!doctype html><title>preview</title><script src=\"/app.js\"></script>", "/app.js": "fetch('/api/hits')", "/vendor.js": `globalThis.vendor = "${"v".repeat(200_000)}";` },
};
