import { DurableObject } from "cloudflare:workers";
import type { ControlEnv } from "./control.ts";

export class OrgCell extends DurableObject {}
export class ProjectCell extends DurableObject {}
export class ThreadCell extends DurableObject {}
export class ContainerCell extends DurableObject {}
export class PersonCell extends DurableObject {}
export class CacheCell extends DurableObject {}
export class PlatformCell extends DurableObject {}

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname !== "/api/v1/health") return Response.json({ error: "not found" }, { status: 404 });
    const cells = Object.entries(env).flatMap(([name, binding]) => binding instanceof Object && "idFromName" in binding ? [name] : []);
    return Response.json({ ok: true, cells: cells.sort() });
  },
} satisfies ExportedHandler<ControlEnv>;
