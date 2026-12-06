import { Effect, Stream } from "effect";

const encoder = new TextEncoder();

export interface BoxRunnerConfig {
  readonly boatUrl: string;
  readonly sandboxId: string;
  readonly apiKey?: string;
  readonly heartbeatTtlSeconds?: number;
}

function readEnv(name: string): string | undefined {
  const proc = (globalThis as { readonly process?: { readonly env?: Readonly<Record<string, string | undefined>> } }).process;
  const value = proc?.env?.[name];
  return value !== undefined && value !== "" ? value : undefined;
}

function runnerConfigFromEnv(): BoxRunnerConfig | undefined {
  const boatUrl = readEnv("VC_BOAT_URL");
  const sandboxId = readEnv("VC_SANDBOX_ID");
  if (boatUrl === undefined || sandboxId === undefined) return undefined;
  return {
    boatUrl,
    sandboxId,
    apiKey: readEnv("BOAT_API_KEY") ?? readEnv("VC_RUN_TOKEN"),
    heartbeatTtlSeconds: Number(readEnv("VC_HEARTBEAT_TTL_SECONDS") ?? "600") || 600,
  };
}

function shellQuote(arg: string): string {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(arg)) return arg;
  return `'${arg.replace(/'/g, "'\\''")}'`;
}

function authHeaders(apiKey?: string): Record<string, string> {
  return {
    "content-type": "application/json",
    ...(apiKey !== undefined && apiKey !== "" ? { authorization: `Bearer ${apiKey}` } : {}),
  };
}

export function createBoxRunner(config: BoxRunnerConfig): {
  readonly heartbeatOnce: Effect.Effect<boolean>;
  readonly heartbeat: Stream.Stream<void>;
  readonly exec: (cmd: ReadonlyArray<string>) => Stream.Stream<Uint8Array>;
} {
  const baseUrl = config.boatUrl.replace(/\/+$/, "");
  const headers = authHeaders(config.apiKey);
  const ttlSeconds = config.heartbeatTtlSeconds ?? 600;

  const heartbeatOnce = Effect.tryPromise({
    try: async () => {
      const response = await globalThis.fetch(`${baseUrl}/sandboxes/${encodeURIComponent(config.sandboxId)}/extend`, {
        method: "POST",
        headers,
        body: JSON.stringify({ ttlSeconds }),
      });
      return response.ok;
    },
    catch: () => false,
  }).pipe(Effect.catch(() => Effect.succeed(false)));

  const heartbeat = Stream.fromEffect(heartbeatOnce).pipe(Stream.as(undefined as void));

  const exec = (cmd: ReadonlyArray<string>): Stream.Stream<Uint8Array> =>
    Stream.unwrap(
      Effect.tryPromise({
        try: async () => {
          const command = cmd.map(shellQuote).join(" ");
          const response = await globalThis.fetch(`${baseUrl}/sandboxes/${encodeURIComponent(config.sandboxId)}/commands`, {
            method: "POST",
            headers,
            body: JSON.stringify({ command, stream: false }),
          });
          const text = await response.text();
          if (!response.ok) {
            return Stream.make(encoder.encode(text));
          }
          const parsed = JSON.parse(text) as { readonly stdout?: string; readonly stderr?: string };
          const chunks: Array<Uint8Array> = [];
          if (typeof parsed.stdout === "string" && parsed.stdout.length > 0) {
            chunks.push(encoder.encode(parsed.stdout));
          }
          if (typeof parsed.stderr === "string" && parsed.stderr.length > 0) {
            chunks.push(encoder.encode(parsed.stderr));
          }
          return chunks.length === 0 ? Stream.empty : Stream.fromIterable(chunks);
        },
        catch: (error) => (error instanceof Error ? error : new Error(String(error))),
      }).pipe(Effect.catch((error) => Effect.succeed(Stream.make(encoder.encode(error.message))))),
    );

  return { heartbeatOnce, heartbeat, exec };
}

export const box: {
  readonly heartbeat: Stream.Stream<void>;
  readonly exec: (cmd: ReadonlyArray<string>) => Stream.Stream<Uint8Array>;
} = {
  heartbeat: Stream.unwrap(
    Effect.sync(() => {
      const cfg = runnerConfigFromEnv();
      if (cfg === undefined) return Stream.make(undefined);
      return createBoxRunner(cfg).heartbeat;
    }),
  ),
  exec: (cmd: ReadonlyArray<string>) =>
    Stream.unwrap(
      Effect.sync(() => {
        const cfg = runnerConfigFromEnv();
        if (cfg === undefined) return Stream.empty;
        return createBoxRunner(cfg).exec(cmd);
      }),
    ),
};
