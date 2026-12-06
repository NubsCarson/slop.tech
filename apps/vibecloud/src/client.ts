import crypto from "node:crypto";
import { Effect } from "effect";

export type FetchLike = typeof fetch;

function defaultSleep(ms: number): Promise<void> {
  return Effect.runPromise(Effect.sleep(`${ms} millis`));
}

export interface DeviceCodeResponse {
  readonly deviceCode: string;
  readonly userCode: string;
  readonly verificationUri: string;
  readonly verificationUriComplete?: string;
  readonly expiresIn: number;
  readonly interval: number;
}

export interface DeviceTokenResponse {
  readonly accessToken: string;
  readonly refreshToken?: string;
  readonly tokenType: string;
  readonly expiresIn?: number;
  readonly scope?: string;
}

export type ToolCallOutcome<T = Record<string, unknown>> =
  | { readonly ok: true; readonly status: number; readonly value: T }
  | { readonly ok: false; readonly status: number; readonly error: string; readonly why?: unknown };

export interface StreamCallbacks {
  readonly onStdout?: (chunk: string) => void;
  readonly onStderr?: (chunk: string) => void;
  readonly onUrl?: (url: string) => void;
}

export interface StreamedRunResult {
  readonly ok: boolean;
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly urls: readonly string[];
  readonly error?: string;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function requestDeviceCode(
  controlUrl: string,
  options: {
    readonly clientId?: string;
    readonly scope?: string;
    readonly computerName?: string;
    readonly fetchImpl?: FetchLike;
  } = {},
): Promise<DeviceCodeResponse> {
  const fetcher = options.fetchImpl ?? fetch;
  const params = new URLSearchParams({
    client_id: options.clientId ?? "vibecloud-cli",
    scope: options.scope ?? "openid profile email offline_access mcp",
    ...(options.computerName === undefined ? {} : { computer_name: options.computerName }),
  });
  const response = await fetcher(`${controlUrl}/auth/device/code`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: params.toString(),
  });
  const raw = parseJson(await response.text());
  const rec = asRecord(raw);
  if (!response.ok || rec === undefined) {
    const detail = asString(rec?.error_description) ?? asString(rec?.error) ?? `HTTP ${response.status}`;
    throw new Error(`Device authorization request failed: ${detail}`);
  }
  const deviceCode = asString(rec.device_code);
  const userCode = asString(rec.user_code);
  const verificationUri = asString(rec.verification_uri);
  if (deviceCode === undefined || userCode === undefined || verificationUri === undefined) {
    throw new Error("Control returned an incomplete device code response.");
  }
  return {
    deviceCode,
    userCode,
    verificationUri,
    verificationUriComplete: asString(rec.verification_uri_complete),
    expiresIn: asNumber(rec.expires_in) ?? 900,
    interval: asNumber(rec.interval) ?? 5,
  };
}

export async function pollDeviceToken(
  controlUrl: string,
  options: {
    readonly deviceCode: string;
    readonly clientId?: string;
    readonly intervalMs?: number;
    readonly maxAttempts?: number;
    readonly fetchImpl?: FetchLike;
    readonly sleepImpl?: (ms: number) => Promise<void>;
  },
): Promise<DeviceTokenResponse> {
  const fetcher = options.fetchImpl ?? fetch;
  const sleep = options.sleepImpl ?? defaultSleep;
  let waitMs = Math.max(10, options.intervalMs ?? 5000);
  const limit = Math.max(1, options.maxAttempts ?? 180);

  for (let attempt = 0; attempt < limit; attempt += 1) {
    const params = new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      device_code: options.deviceCode,
      client_id: options.clientId ?? "vibecloud-cli",
    });
    const response = await fetcher(`${controlUrl}/auth/device/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: params.toString(),
    });
    const rec = asRecord(parseJson(await response.text()));
    if (response.ok && rec !== undefined) {
      const accessToken = asString(rec.access_token);
      if (accessToken === undefined) throw new Error("Token response missing access_token.");
      return {
        accessToken,
        refreshToken: asString(rec.refresh_token),
        tokenType: asString(rec.token_type) ?? "Bearer",
        expiresIn: asNumber(rec.expires_in),
        scope: asString(rec.scope),
      };
    }
    const err = asString(rec?.error) ?? `http_${response.status}`;
    if (err === "authorization_pending") {
      if (attempt + 1 < limit) await sleep(waitMs);
      continue;
    }
    if (err === "slow_down") {
      waitMs += 1000;
      if (attempt + 1 < limit) await sleep(waitMs);
      continue;
    }
    if (err === "expired_token") throw new Error("Device code expired before confirmation.");
    if (err === "access_denied") throw new Error("Sign-in was denied.");
    throw new Error(`Device token exchange failed: ${asString(rec?.error_description) ?? err}`);
  }
  throw new Error("Timed out waiting for device code confirmation.");
}

function formatToolRefusal(why: unknown, fallbackStatus: number): string {
  const rec = asRecord(why);
  if (rec === undefined) return `Request failed (HTTP ${fallbackStatus})`;
  const kind = asString(rec.kind);
  if (kind === "NotPermitted") return `Permission denied (requires ${asString(rec.needs) ?? "authorization"})`;
  if (kind === "NeedsBrowser") return `Action requires the browser: ${asString(rec.url) ?? "open slop.tech"}`;
  if (kind === "Rejected") return asString(rec.reason) ?? asString(rec.message) ?? "Request rejected";
  if (kind === "NotAnInput") return asString(rec.issues) ?? "Invalid input";
  return asString(rec.message) ?? asString(rec.error) ?? `Request failed (HTTP ${fallbackStatus})`;
}

export async function callControlTool<T = Record<string, unknown>>(
  controlUrl: string,
  accessToken: string,
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  options: { readonly idempotencyKey?: string; readonly fetchImpl?: FetchLike } = {},
): Promise<ToolCallOutcome<T>> {
  const fetcher = options.fetchImpl ?? fetch;
  const idem = options.idempotencyKey ?? crypto.randomUUID();
  const response = await fetcher(`${controlUrl}/api/v1/tools/${encodeURIComponent(toolName)}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      authorization: `Bearer ${accessToken}`,
      "idempotency-key": idem,
    },
    body: JSON.stringify(input),
  });
  const text = await response.text();
  const parsed = parseJson(text);
  const rec = asRecord(parsed);

  if (rec?.kind === "refused") {
    return { ok: false, status: response.status, error: formatToolRefusal(rec.why, response.status), why: rec.why };
  }
  if (!response.ok) {
    const detail = asString(rec?.error) ?? asString(rec?.message) ?? (text.trim() || `HTTP ${response.status}`);
    return { ok: false, status: response.status, error: detail, why: rec };
  }
  if (rec?.kind === "done" && "value" in rec) {
    return { ok: true, status: response.status, value: rec.value as T };
  }
  return { ok: true, status: response.status, value: (parsed ?? {}) as T };
}

function extractUrls(text: string, sink: Set<string>, onUrl?: (url: string) => void): void {
  const matches = text.match(/https?:\/\/[^\s"'<>]+/g);
  if (matches === null) return;
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;)]+$/, "");
    if (!sink.has(cleaned)) {
      sink.add(cleaned);
      onUrl?.(cleaned);
    }
  }
}

function handleStreamFrame(
  frame: Record<string, unknown>,
  state: { stdout: string; stderr: string; exitCode: number; error?: string },
  urls: Set<string>,
  callbacks: StreamCallbacks,
): void {
  const type = asString(frame.type);
  if (type === "stdout" && typeof frame.data === "string") {
    state.stdout += frame.data;
    callbacks.onStdout?.(frame.data);
    extractUrls(frame.data, urls, callbacks.onUrl);
    return;
  }
  if (type === "stderr" && typeof frame.data === "string") {
    state.stderr += frame.data;
    callbacks.onStderr?.(frame.data);
    extractUrls(frame.data, urls, callbacks.onUrl);
    return;
  }
  if (type === "url" && typeof frame.url === "string") {
    if (!urls.has(frame.url)) {
      urls.add(frame.url);
      callbacks.onUrl?.(frame.url);
    }
    return;
  }
  if (type === "exit") {
    state.exitCode = asNumber(frame.exitCode) ?? (frame.success === false ? 1 : 0);
    return;
  }
  if (type === "error") {
    state.exitCode = 1;
    state.error = asString(frame.message) ?? asString(frame.error) ?? "Remote command error";
  }
}

export async function streamControlTool(
  controlUrl: string,
  accessToken: string,
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  callbacks: StreamCallbacks & { readonly fetchImpl?: FetchLike } = {},
): Promise<StreamedRunResult> {
  const fetcher = callbacks.fetchImpl ?? fetch;
  const response = await fetcher(`${controlUrl}/api/v1/tools/${encodeURIComponent(toolName)}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/x-ndjson, text/event-stream, application/json",
      authorization: `Bearer ${accessToken}`,
      "idempotency-key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  const state: { stdout: string; stderr: string; exitCode: number; error?: string } = { stdout: "", stderr: "", exitCode: 0 };
  const urls = new Set<string>();

  if (!response.ok) {
    const text = await response.text();
    const rec = asRecord(parseJson(text));
    const message = rec?.kind === "refused"
      ? formatToolRefusal(rec.why, response.status)
      : (asString(rec?.error) ?? asString(rec?.message) ?? `HTTP ${response.status}`);
    return { ok: false, exitCode: 1, stdout: "", stderr: "", urls: [], error: message };
  }

  if (contentType.includes("ndjson") || contentType.includes("event-stream")) {
    const rawText = await response.text();
    for (const rawLine of rawText.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (trimmed === "" || trimmed.startsWith(":") || trimmed.startsWith("event:")) continue;
      const jsonText = trimmed.startsWith("data:") ? trimmed.slice(5).trim() : trimmed;
      const frame = asRecord(parseJson(jsonText));
      if (frame !== undefined) handleStreamFrame(frame, state, urls, callbacks);
    }
    return { ok: state.exitCode === 0 && state.error === undefined, exitCode: state.exitCode, stdout: state.stdout, stderr: state.stderr, urls: [...urls], error: state.error };
  }

  const parsed = asRecord(parseJson(await response.text()));
  if (parsed?.kind === "refused") {
    return { ok: false, exitCode: 1, stdout: "", stderr: "", urls: [], error: formatToolRefusal(parsed.why, response.status) };
  }
  const value = parsed?.kind === "done" ? (asRecord(parsed.value) ?? {}) : (parsed ?? {});
  const stdout = typeof value.stdout === "string" ? value.stdout : "";
  const stderr = typeof value.stderr === "string" ? value.stderr : "";
  if (stdout !== "") {
    callbacks.onStdout?.(stdout);
    extractUrls(stdout, urls, callbacks.onUrl);
  }
  if (stderr !== "") {
    callbacks.onStderr?.(stderr);
    extractUrls(stderr, urls, callbacks.onUrl);
  }
  if (Array.isArray(value.urls)) {
    for (const entry of value.urls) {
      if (typeof entry === "string" && entry !== "" && !urls.has(entry)) {
        urls.add(entry);
        callbacks.onUrl?.(entry);
      }
    }
  }
  const exitCode = asNumber(value.exitCode) ?? (value.ok === false ? 1 : 0);
  return { ok: exitCode === 0, exitCode, stdout, stderr, urls: [...urls] };
}
