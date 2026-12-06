import { Effect } from "effect";
import type { AreaModule, CellRef } from "@vc/kit";
import { verifySignedWebhook } from "./crypto.ts";
import { buildsVault } from "./vault.ts";

type WebhookDef = AreaModule<"builds">["webhooks"][number];

const defaultSecrets = {
  appstore: "whsec_appstore_twin",
  play: "whsec_play_twin",
  runners: "whsec_runners_twin",
  devices: "whsec_devices_twin",
} as const;

function parseJson(bytes: Uint8Array): Record<string, unknown> | undefined {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function resolveCell(vendor: string, externalId: string | undefined): CellRef | undefined {
  if (externalId === undefined) return undefined;
  const hit = buildsVault.resolveExternal(vendor, externalId);
  return hit === undefined ? undefined : { kind: "project", org: hit.org, project: hit.project };
}

function makeWebhook(
  vendor: keyof typeof defaultSecrets,
  sigHeaderName: string,
  eventType: string,
  extract: (payload: Record<string, unknown>) => { readonly externalId?: string; readonly body: unknown } | undefined,
): WebhookDef {
  return {
    vendor,
    verify: (headers, body) =>
      Effect.tryPromise({
        try: async () => {
          const ok = await verifySignedWebhook(headers.get(sigHeaderName), defaultSecrets[vendor], body);
          if (!ok) return undefined;
          const payload = parseJson(body);
          if (payload === undefined) return undefined;
          const extracted = extract(payload);
          if (extracted === undefined) return [];
          const cell = resolveCell(vendor, extracted.externalId);
          if (cell === undefined) return [];
          return [{ cell, type: eventType, body: extracted.body }];
        },
        catch: () => ({ kind: "Unsigned" as const }),
      }).pipe(Effect.flatMap((result) => (result === undefined ? Effect.fail({ kind: "Unsigned" as const }) : Effect.succeed(result)))),
  };
}

export const buildsWebhooks: ReadonlyArray<WebhookDef> = [
  makeWebhook("appstore", "x-appstore-signature", "builds.appstore.review", (payload) => {
    const data = asRecord(payload.data);
    const state = asString(data?.state);
    const submissionId = asString(data?.submissionId);
    if (state === undefined || submissionId === undefined) return undefined;
    return {
      externalId: submissionId,
      body: {
        submissionId,
        state,
        ...(asString(data?.reason) === undefined ? {} : { reason: asString(data?.reason) }),
      },
    };
  }),
  makeWebhook("play", "x-play-signature", "builds.play.review", (payload) => {
    const data = asRecord(payload.data);
    const status = asString(data?.status);
    const packageName = asString(data?.packageName);
    if (status === undefined || packageName === undefined) return undefined;
    return {
      externalId: packageName,
      body: {
        packageName,
        status,
        ...(asString(data?.message) === undefined ? {} : { message: asString(data?.message) }),
      },
    };
  }),
  makeWebhook("runners", "x-runners-signature", "builds.runners.job", (payload) => {
    const type = asString(payload.type);
    const job = asRecord(payload.job);
    const jobId = asString(job?.id);
    if (type === undefined || jobId === undefined) return undefined;
    return {
      externalId: jobId,
      body: {
        jobId,
        event: type,
        status: asString(job?.status) ?? "",
      },
    };
  }),
  makeWebhook("devices", "x-devices-signature", "builds.devices.session", (payload) => {
    const session = asRecord(payload.session);
    const sessionId = asString(session?.id);
    const billedSeconds = typeof session?.billedSeconds === "number" ? session.billedSeconds : 0;
    if (sessionId === undefined) return undefined;
    return {
      externalId: sessionId,
      body: {
        sessionId,
        status: asString(session?.status) ?? "ended",
        billedSeconds,
        ...(asString(session?.recordingUrl) === undefined ? {} : { recordingUrl: asString(session?.recordingUrl) }),
      },
    };
  }),
];
