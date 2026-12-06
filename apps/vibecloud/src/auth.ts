import crypto from "node:crypto";
import os from "node:os";
import { callControlTool, pollDeviceToken, requestDeviceCode, type DeviceCodeResponse, type FetchLike } from "./client.ts";
import { clearSession, loadSession, resolveControlUrl, saveSession, type PairedComputer, type SessionData, type SessionUser } from "./config.ts";

export interface AuthDeps {
  readonly configDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: FetchLike;
  readonly sleepImpl?: (ms: number) => Promise<void>;
  readonly nowImpl?: () => number;
  readonly onDeviceCode?: (code: DeviceCodeResponse, computerName: string) => void;
}

export interface LoginResult {
  readonly session: SessionData;
  readonly sessionPath: string;
  readonly deviceCode: DeviceCodeResponse;
}

export interface WhoamiResult {
  readonly controlUrl: string;
  readonly user: SessionUser;
  readonly computer?: PairedComputer;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

async function resolveUserInfo(
  controlUrl: string,
  accessToken: string,
  orgHint?: string,
  fetchImpl?: FetchLike,
): Promise<SessionUser> {
  const org = orgHint?.trim() || "default";
  const outcome = await callControlTool<Record<string, unknown>>(
    controlUrl,
    accessToken,
    "identity_readOrg",
    { org },
    { fetchImpl },
  );
  if (outcome.ok) {
    const val = asRecord(outcome.value) ?? {};
    const user = asRecord(val.user) ?? val;
    return {
      id: asString(user.id),
      email: asString(user.email),
      name: asString(user.name),
      org: asString(val.org) ?? asString(user.org) ?? orgHint,
      role: asString(val.role) ?? asString(user.role),
    };
  }
  return {};
}

export async function loginWithDeviceCode(
  options: {
    readonly controlUrl?: string;
    readonly computerName?: string;
    readonly org?: string;
    readonly pollIntervalMs?: number;
    readonly maxAttempts?: number;
  } & AuthDeps = {},
): Promise<LoginResult> {
  const env = options.env ?? process.env;
  const existing = loadSession(options.configDir, env);
  const controlUrl = resolveControlUrl(options.controlUrl, existing, env);
  const computerName = options.computerName?.trim() || os.hostname();
  const deviceCode = await requestDeviceCode(controlUrl, {
    computerName,
    fetchImpl: options.fetchImpl,
  });
  options.onDeviceCode?.(deviceCode, computerName);

  const token = await pollDeviceToken(controlUrl, {
    deviceCode: deviceCode.deviceCode,
    intervalMs: options.pollIntervalMs ?? deviceCode.interval * 1000,
    maxAttempts: options.maxAttempts,
    fetchImpl: options.fetchImpl,
    sleepImpl: options.sleepImpl,
  });

  const now = (options.nowImpl ?? Date.now)();
  const user = await resolveUserInfo(controlUrl, token.accessToken, options.org ?? existing?.user?.org, options.fetchImpl);
  const computer: PairedComputer = {
    id: existing?.computer?.id ?? `cmp_${crypto.randomBytes(6).toString("hex")}`,
    name: computerName,
    pairedAt: new Date(now).toISOString(),
  };

  const session: SessionData = {
    controlUrl,
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    tokenType: token.tokenType,
    scope: token.scope,
    expiresAt: token.expiresIn === undefined ? undefined : new Date(now + token.expiresIn * 1000).toISOString(),
    user,
    computer,
    gitHosts: existing?.gitHosts,
  };
  const sessionPath = saveSession(session, options.configDir, env);
  return { session, sessionPath, deviceCode };
}

export function logoutSession(deps: Pick<AuthDeps, "configDir" | "env"> = {}): { readonly cleared: boolean } {
  return { cleared: clearSession(deps.configDir, deps.env) };
}

export async function whoamiSession(
  deps: Pick<AuthDeps, "configDir" | "env" | "fetchImpl"> & { readonly org?: string } = {},
): Promise<WhoamiResult> {
  const session = loadSession(deps.configDir, deps.env);
  if (session === undefined) throw new Error("Not signed in. Run `vibecloud login` first.");
  const live = await resolveUserInfo(session.controlUrl, session.accessToken, deps.org ?? session.user?.org, deps.fetchImpl);
  const merged: SessionUser = {
    id: live.id ?? session.user?.id,
    email: live.email ?? session.user?.email,
    name: live.name ?? session.user?.name,
    org: live.org ?? session.user?.org,
    role: live.role ?? session.user?.role,
  };
  return { controlUrl: session.controlUrl, user: merged, computer: session.computer };
}

export async function pairComputer(
  options: {
    readonly controlUrl?: string;
    readonly computerName?: string;
    readonly org?: string;
    readonly project?: string;
    readonly thread?: string;
    readonly pollIntervalMs?: number;
    readonly maxAttempts?: number;
  } & AuthDeps = {},
): Promise<{ readonly computer: PairedComputer; readonly sessionPath: string }> {
  const env = options.env ?? process.env;
  const existing = loadSession(options.configDir, env);
  if (existing === undefined) {
    const logged = await loginWithDeviceCode(options);
    return { computer: logged.session.computer!, sessionPath: logged.sessionPath };
  }
  const computerName = options.computerName?.trim() || os.hostname();
  const computerId = existing.computer?.id ?? `cmp_${crypto.randomBytes(6).toString("hex")}`;
  const targetOrg = options.org?.trim() || existing.user?.org || "default";
  const hasThreadTarget = options.project !== undefined && options.project !== "" && options.thread !== undefined && options.thread !== "";
  const outcome = hasThreadTarget
    ? await callControlTool<Record<string, unknown>>(
      existing.controlUrl,
      existing.accessToken,
      "handoff_confirmCode",
      { org: targetOrg, project: options.project, thread: options.thread, key: computerId },
      { fetchImpl: options.fetchImpl },
    )
    : await callControlTool<Record<string, unknown>>(
      existing.controlUrl,
      existing.accessToken,
      "identity_pairComputer",
      { org: targetOrg, key: computerId },
      { fetchImpl: options.fetchImpl },
    );
  if (!outcome.ok && outcome.status !== 404) {
    throw new Error(`Failed to pair computer: ${outcome.error}`);
  }
  const now = (options.nowImpl ?? Date.now)();
  const computer: PairedComputer = {
    id: asString(asRecord(outcome.ok ? outcome.value : undefined)?.computerId) ?? computerId,
    name: computerName,
    pairedAt: new Date(now).toISOString(),
  };
  const sessionPath = saveSession({ ...existing, computer }, options.configDir, env);
  return { computer, sessionPath };
}

export async function unpairComputer(
  deps: Pick<AuthDeps, "configDir" | "env" | "fetchImpl"> & {
    readonly org?: string;
    readonly project?: string;
    readonly thread?: string;
  } = {},
): Promise<{ readonly unpaired: boolean; readonly computerId?: string }> {
  const env = deps.env ?? process.env;
  const existing = loadSession(deps.configDir, env);
  if (existing === undefined) return { unpaired: false };
  const computerId = existing.computer?.id;
  const targetOrg = deps.org?.trim() || existing.user?.org || "default";
  const hasThreadTarget = deps.project !== undefined && deps.project !== "" && deps.thread !== undefined && deps.thread !== "";
  const outcome = hasThreadTarget
    ? await callControlTool<Record<string, unknown>>(
      existing.controlUrl,
      existing.accessToken,
      "handoff_forgetComputer",
      {
        org: targetOrg,
        project: deps.project,
        thread: deps.thread,
        ...(computerId === undefined ? {} : { key: computerId }),
      },
      { fetchImpl: deps.fetchImpl },
    )
    : await callControlTool<Record<string, unknown>>(
      existing.controlUrl,
      existing.accessToken,
      "identity_forgetComputer",
      {
        org: targetOrg,
        ...(computerId === undefined ? {} : { key: computerId }),
      },
      { fetchImpl: deps.fetchImpl },
    );
  if (!outcome.ok && outcome.status !== 404) {
    throw new Error(`Failed to unpair computer: ${outcome.error}`);
  }
  clearSession(deps.configDir, env);
  return { unpaired: true, computerId };
}
