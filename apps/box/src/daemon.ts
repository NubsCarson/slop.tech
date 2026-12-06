import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Stream } from "effect";
import type { ContainerId, OrgId, ProjectId } from "@vc/kit";
import { createBoxCache } from "@vc/cache";
import { createBoxRunner } from "@vc/containers";
import { authorizeRunRequest, type ExpectedRunScope, type RunTokenClaims } from "./auth.ts";
import { createEgressGuard, type EgressAuditEntry, type EgressGuard, type EgressPolicy } from "./egress.ts";
import { runStreamingExec } from "./exec.ts";
import { createHarnessManager, type HarnessManager, type HarnessSessionRecord } from "./harness.ts";
import { programs } from "./programs.vibe";

export interface HeartbeatPayload {
  readonly org: OrgId;
  readonly project: ProjectId;
  readonly container: ContainerId;
  readonly seq: number;
  readonly at: string;
}

export interface BoxDaemonConfig {
  readonly org: OrgId;
  readonly project: ProjectId;
  readonly container: ContainerId;
  readonly runTokenSecret: string;
  readonly workspaceDir: string;
  readonly volumesRoot?: string;
  readonly egressPolicy?: EgressPolicy;
  readonly controlUrl?: string;
  readonly cacheUrl?: string;
  readonly cacheToken?: string;
  readonly boatUrl?: string;
  readonly sandboxId?: string;
  readonly boatApiKey?: string;
  readonly host?: string;
  readonly port?: number;
  readonly clock?: () => number;
  readonly onHeartbeat?: (payload: HeartbeatPayload) => void | Promise<void>;
}

export interface BoxDaemonHandle {
  readonly url: string;
  readonly port: number;
  readonly emitHeartbeat: () => Promise<HeartbeatPayload>;
  /** @throws {never} */
  readonly egressLogs: () => ReadonlyArray<EgressAuditEntry>;
  /** @throws {never} */
  readonly harnessSessions: () => ReadonlyArray<HarnessSessionRecord>;
  readonly close: () => Promise<void>;
}

interface DaemonRuntime {
  readonly config: BoxDaemonConfig;
  readonly now: () => number;
  readonly startedAt: number;
  readonly egressGuard: EgressGuard;
  readonly harness: HarnessManager;
  readonly expectedScope: ExpectedRunScope;
  readonly emitHeartbeat: () => Promise<HeartbeatPayload>;
  readonly requestShutdown: () => void;
  readonly getHeartbeatCount: () => number;
}

function readBodyText(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Array<Buffer> = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function parseJsonBody(text: string): Record<string, unknown> | undefined {
  if (text.trim() === "") return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function writeJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": String(Buffer.byteLength(payload)),
  });
  res.end(payload);
}

function strField(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const value = obj[key];
  return typeof value === "string" ? value : fallback;
}

function stringArray(value: unknown): ReadonlyArray<string> | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.every((item): item is string => typeof item === "string") ? value : undefined;
}

function stringRecord(value: unknown): Readonly<Record<string, string>> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

async function handleCacheEndpoint(
  rt: DaemonRuntime,
  mode: "restore" | "save",
  body: Record<string, unknown>,
  claims: RunTokenClaims,
  res: ServerResponse,
): Promise<void> {
  const baseUrl = strField(body, "baseUrl", rt.config.cacheUrl ?? "");
  const namespace = strField(body, "namespace", claims.org);
  const kind = strField(body, "kind", "BuildOutput");
  const hash = strField(body, "hash");
  if (baseUrl === "" || hash === "") {
    await Effect.runPromise(mode === "restore" ? programs.cache.restore : programs.cache.save);
    writeJson(res, 200, { ok: true, mode, delegated: "programs.cache", hit: false });
    return;
  }
  const payloadBase64 = strField(body, "payloadBase64");
  const payloadBytes = payloadBase64 !== "" ? new Uint8Array(Buffer.from(payloadBase64, "base64")) : new Uint8Array();
  let restoredBytes: Uint8Array | undefined;
  const client = createBoxCache({
    baseUrl,
    token: strField(body, "token", rt.config.cacheToken ?? "") || undefined,
    namespace,
    kind,
    hash,
    expectedSha256: strField(body, "expectedSha256") || undefined,
    requireTrusted: body.requireTrusted === true,
    payload: payloadBytes,
    onRestored: (bytes) => {
      restoredBytes = bytes;
    },
  });
  const outcome = await Effect.runPromise(
    (mode === "restore" ? client.restore : client.save).pipe(
      Effect.map((result) => ({ ok: true as const, result })),
      Effect.catch((error) => Effect.succeed({ ok: false as const, error: error.message })),
    ),
  );
  if (!outcome.ok) {
    writeJson(res, 502, { ok: false, error: outcome.error });
    return;
  }
  writeJson(res, 200, {
    ok: true,
    mode,
    ...outcome.result,
    ...(restoredBytes === undefined ? {} : { payloadBase64: Buffer.from(restoredBytes).toString("base64") }),
  });
}

async function handleAuthorizedRoute(
  rt: DaemonRuntime,
  method: string,
  pathname: string,
  body: Record<string, unknown>,
  claims: RunTokenClaims,
  res: ServerResponse,
): Promise<void> {
  if (method === "POST" && pathname === "/exec") {
    const cmd = stringArray(body.cmd);
    if (cmd === undefined || cmd.length === 0) {
      writeJson(res, 400, { ok: false, error: "cmd array of strings is required" });
      return;
    }
    res.writeHead(200, { "content-type": "application/x-ndjson" });
    await runStreamingExec(
      {
        cmd,
        cwd: strField(body, "cwd") || undefined,
        env: stringRecord(body.env),
        stdin: strField(body, "stdin") || undefined,
        egressTargets: stringArray(body.egressTargets),
      },
      rt.config.workspaceDir,
      rt.egressGuard,
      rt.now,
      (frame) => {
        res.write(`${JSON.stringify(frame)}\n`);
      },
    );
    res.end();
    return;
  }

  if (method === "POST" && pathname === "/checks/run") {
    const version = typeof body.version === "number" ? body.version : 1;
    const status = await Effect.runPromise(programs.checks.run(version));
    writeJson(res, 200, { ok: status === "passed", version, status, trusted: claims.trusted });
    return;
  }

  if (method === "POST" && pathname === "/preview/build") {
    const version = typeof body.version === "number" ? body.version : 1;
    const built = await Effect.runPromise(programs.hosting.buildPreview(version));
    writeJson(res, 200, { ok: true, version, bundle: built.bundle });
    return;
  }

  if (method === "POST" && pathname === "/cache/restore") {
    await handleCacheEndpoint(rt, "restore", body, claims, res);
    return;
  }

  if (method === "POST" && pathname === "/cache/save") {
    await handleCacheEndpoint(rt, "save", body, claims, res);
    return;
  }

  if (method === "POST" && pathname === "/egress/check") {
    const host = strField(body, "host", strField(body, "url"));
    const decision = rt.egressGuard.checkHost(host);
    writeJson(res, decision.allowed ? 200 : 403, { ok: decision.allowed, ...decision });
    return;
  }

  if (method === "GET" && pathname === "/egress/logs") {
    writeJson(res, 200, { ok: true, mode: rt.egressGuard.policy.mode, logs: rt.egressGuard.logs() });
    return;
  }

  if (method === "POST" && pathname === "/harness/launch") {
    const vendor = strField(body, "vendor");
    const personId = strField(body, "personId");
    const accountSlot = body.accountSlot === "second" ? "second" : "first";
    const launched = rt.harness.launch({
      vendor,
      personId,
      accountSlot,
      threadId: strField(body, "threadId") || undefined,
      prompt: strField(body, "prompt") || undefined,
      extraEnv: stringRecord(body.env),
    });
    if (!launched.ok) {
      writeJson(res, launched.status, { ok: false, error: launched.error });
      return;
    }
    writeJson(res, 201, { ok: true, session: launched.session });
    return;
  }

  if (method === "DELETE" && pathname.startsWith("/harness/volume/")) {
    const personId = decodeURIComponent(pathname.slice("/harness/volume/".length));
    const wiped = rt.harness.wipePersonVolume(personId);
    writeJson(res, wiped.ok ? 200 : 400, wiped);
    return;
  }

  if (method === "POST" && pathname === "/heartbeat") {
    const payload = await rt.emitHeartbeat();
    writeJson(res, 200, { ok: true, heartbeat: payload });
    return;
  }

  if (method === "POST" && pathname === "/shutdown") {
    writeJson(res, 200, { ok: true, shuttingDown: true });
    rt.requestShutdown();
    return;
  }

  writeJson(res, 404, { ok: false, error: `no route ${method} ${pathname}` });
}

async function handleDaemonRequest(rt: DaemonRuntime, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const method = (req.method ?? "GET").toUpperCase();
  const pathname = (req.url ?? "/").split("?")[0] ?? "/";

  if (method === "GET" && pathname === "/health") {
    writeJson(res, 200, {
      ok: true,
      org: rt.config.org,
      project: rt.config.project,
      container: rt.config.container,
      uptimeMs: Math.max(0, rt.now() - rt.startedAt),
      egressMode: rt.egressGuard.policy.mode,
      heartbeats: rt.getHeartbeatCount(),
      activeHarnessSessions: rt.harness.listSessions().filter((s) => s.status === "running").length,
    });
    return;
  }

  const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization : undefined;
  const auth = await authorizeRunRequest(authHeader, rt.expectedScope, rt.config.runTokenSecret, rt.now());
  if (!auth.ok) {
    writeJson(res, auth.status, { ok: false, error: auth.error });
    return;
  }

  const rawText = method === "GET" || method === "HEAD" ? "" : await readBodyText(req);
  const body = parseJsonBody(rawText);
  if (body === undefined) {
    writeJson(res, 400, { ok: false, error: "invalid JSON body" });
    return;
  }

  await handleAuthorizedRoute(rt, method, pathname, body, auth.claims, res);
}

export async function startBoxDaemon(config: BoxDaemonConfig): Promise<BoxDaemonHandle> {
  const now = config.clock ?? (() => Date.now());
  const startedAt = now();
  mkdirSync(config.workspaceDir, { recursive: true });
  const volumesRoot = config.volumesRoot ?? join(tmpdir(), `vc-box-volumes-${config.container}`);
  mkdirSync(volumesRoot, { recursive: true });

  const egressGuard = createEgressGuard(config.egressPolicy ?? { mode: "open" }, now);
  const harness = createHarnessManager(volumesRoot, config.org, now);
  const expectedScope: ExpectedRunScope = { org: config.org, project: config.project, container: config.container };
  let heartbeatSeq = 0;
  const serverRef: { current?: Server } = {};
  let closing = false;

  async function emitHeartbeat(): Promise<HeartbeatPayload> {
    if (config.boatUrl !== undefined && config.sandboxId !== undefined) {
      const runner = createBoxRunner({
        boatUrl: config.boatUrl,
        sandboxId: config.sandboxId,
        apiKey: config.boatApiKey,
      });
      await Effect.runPromise(runner.heartbeatOnce);
    } else {
      await Effect.runPromise(programs.containers.heartbeat.pipe(Stream.take(1), Stream.runDrain));
    }
    heartbeatSeq += 1;
    const payload: HeartbeatPayload = {
      org: config.org,
      project: config.project,
      container: config.container,
      seq: heartbeatSeq,
      at: new Date(now()).toISOString(),
    };
    if (config.onHeartbeat !== undefined) {
      await config.onHeartbeat(payload);
    }
    if (config.controlUrl !== undefined && config.controlUrl !== "") {
      const target = `${config.controlUrl.replace(/\/+$/, "")}/api/v1/box/heartbeat`;
      await globalThis
        .fetch(target, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        })
        .catch(() => undefined);
    }
    return payload;
  }

  const runtime: DaemonRuntime = {
    config,
    now,
    startedAt,
    egressGuard,
    harness,
    expectedScope,
    emitHeartbeat,
    requestShutdown: () => {
      if (!closing) {
        closing = true;
        serverRef.current?.close();
      }
    },
    getHeartbeatCount: () => heartbeatSeq,
  };

  const httpServer = createServer((req, res) => {
    void handleDaemonRequest(runtime, req, res).catch((err: unknown) => {
      if (!res.headersSent) {
        writeJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    });
  });
  serverRef.current = httpServer;

  const listenHost = config.host ?? "127.0.0.1";
  const listenPort = config.port ?? 0;

  await new Promise<void>((resolveListen, rejectListen) => {
    httpServer.once("error", rejectListen);
    httpServer.listen(listenPort, listenHost, () => {
      httpServer.off("error", rejectListen);
      resolveListen();
    });
  });

  const address = httpServer.address();
  const actualPort = typeof address === "object" && address !== null ? address.port : listenPort;
  const url = `http://${listenHost}:${actualPort}`;

  const close = async (): Promise<void> => {
    if (closing && !httpServer.listening) return;
    closing = true;
    await new Promise<void>((resolveClose) => {
      if (!httpServer.listening) {
        resolveClose();
        return;
      }
      httpServer.close(() => resolveClose());
    });
  };

  return {
    url,
    port: actualPort,
    emitHeartbeat,
    egressLogs: () => egressGuard.logs(),
    harnessSessions: () => harness.listSessions(),
    close,
  };
}
