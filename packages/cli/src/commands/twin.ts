import { spawn } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";
import { defineCommand, type CliContext, type CommandResult } from "../runner.ts";

const TWIN_NAMES = ["stripe", "boat", "artifacts", "github", "cloudflare", "railway", "telegram", "webpush", "appstore", "play", "runners", "devices", "harness", "oauth", "clock"] as const;
type TwinName = (typeof TWIN_NAMES)[number];
const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const UP = `
import { Effect } from "effect"
import { Twins, startTwins } from "./src/index.ts"
const [which, port] = JSON.parse(process.argv[1])
await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
  const { endpoints } = yield* Twins
  process.stdout.write(JSON.stringify({ endpoints, controls: endpoints.clock.replace(/\\/clock$/, "/__twin") }) + "\\n")
  yield* Effect.never
}).pipe(Effect.provide(startTwins(which, port)))))
`;

const VERIFY = `
import { Effect } from "effect"
import { startTwins } from "./src/index.ts"
import { verify } from "./src/verify.vibe"
const [name] = JSON.parse(process.argv[1])
const verdict = await Effect.runPromise(Effect.scoped(verify(name, process.env).pipe(Effect.provide(startTwins([name, "clock"], 0)))))
process.stdout.write(JSON.stringify(verdict) + "\\n")
process.exit(0)
`;

interface Verdict {
  readonly twin: string;
  readonly credentials: boolean;
  readonly message: string;
  readonly agrees: boolean | null;
  readonly probes: ReadonlyArray<{ readonly label: string; readonly twin: { readonly status: number }; readonly real?: { readonly status: number }; readonly diffs: ReadonlyArray<string> }>;
}

interface Up {
  readonly endpoints: Readonly<Record<TwinName, string>>;
  readonly controls: string;
}

function isTwinName(name: string): name is TwinName {
  return (TWIN_NAMES as readonly string[]).includes(name);
}

function launch(ctx: CliContext, program: string, args: unknown) {
  return spawn(process.execPath, ["--import", "vibelang/register", "--input-type=module", "--eval", program, JSON.stringify(args)], {
    cwd: path.join(ctx.rootDir, "packages/twins"),
    stdio: ["ignore", "pipe", "inherit"],
  });
}

function firstLine<T>(child: ReturnType<typeof launch>, ctx: CliContext, marker: keyof T): Promise<T | undefined> {
  return new Promise((resolve) => {
    let answered = false;
    createInterface({ input: child.stdout }).on("line", (line) => {
      const parsed = answered ? undefined : parseLine<T>(line, marker);
      if (parsed === undefined) {
        ctx.io.writeErr(`${line}\n`);
        return;
      }
      answered = true;
      resolve(parsed);
    });
    child.once("exit", () => { resolve(undefined); });
  });
}

function parseLine<T>(line: string, marker: keyof T): T | undefined {
  try {
    const value: unknown = JSON.parse(line);
    return typeof value === "object" && value !== null && marker in value ? (value as T) : undefined;
  } catch {
    return undefined;
  }
}

function parseNames(only: string | undefined): readonly TwinName[] | string {
  if (only === undefined) return TWIN_NAMES;
  const names = only.split(",").map((name) => name.trim()).filter((name) => name !== "");
  const unknown = names.filter((name) => !isTwinName(name));
  return unknown.length > 0 ? `Unknown twin: ${unknown.join(", ")}. Twins: ${TWIN_NAMES.join(", ")}.` : [...new Set([...names.filter(isTwinName), "clock" as const])];
}

async function up(ctx: CliContext, only: string | undefined, port: string | undefined): Promise<CommandResult> {
  const names = parseNames(only);
  if (typeof names === "string") return { ok: false, message: names, exitCode: 2 };
  const portNumber = port === undefined ? 0 : Number(port);
  if (!Number.isInteger(portNumber) || portNumber < 0 || portNumber > 65_535) return { ok: false, message: `--port must be a port number, not ${String(port)}.`, exitCode: 2 };
  const child = launch(ctx, UP, [names, portNumber]);
  const ready = await firstLine<Up>(child, ctx, "endpoints");
  if (ready === undefined) {
    child.kill();
    return { ok: false, message: "The twins did not start; their output is above.", exitCode: 1 };
  }
  const stop = () => { child.kill(); };
  for (const signal of SIGNALS) process.once(signal, stop);
  child.once("exit", (code) => { process.exit(code ?? 0); });
  return {
    ok: true,
    data: { twins: names, ...ready },
    lines: [
      ...names.map((name) => `${name.padEnd(11)}${ready.endpoints[name]}`),
      `controls   ${ready.controls}/{reset,clock,calls,fail}`,
      "Serving until Ctrl+C.",
    ],
  };
}

async function verify(ctx: CliContext, name: string | undefined): Promise<CommandResult> {
  if (name === undefined || !isTwinName(name)) return { ok: false, message: `Name the twin to verify: ${TWIN_NAMES.join(", ")}.`, exitCode: 2 };
  const child = launch(ctx, VERIFY, [name]);
  const verdict = await firstLine<Verdict>(child, ctx, "probes");
  child.kill();
  if (verdict === undefined) return { ok: false, message: `Verifying the ${name} twin failed; its output is above.`, exitCode: 1 };
  const lines = [
    `${name}: ${verdict.message}`,
    ...verdict.probes.flatMap((probe) => [
      `  ${probe.label}: twin ${String(probe.twin.status)}${probe.real === undefined ? "" : `, real ${String(probe.real.status)}`}`,
      ...probe.diffs.map((diff) => `    ${diff}`),
    ]),
  ];
  return verdict.agrees === false ? { ok: false, message: lines.join("\n"), exitCode: 1, data: verdict } : { ok: true, data: verdict, lines };
}

export const twinCommand = defineCommand({
  name: "twin",
  summary: "Start the digital twins, or verify one against the real service",
  usage: "pnpm cli twin up [--only stripe,boat] [--port 8787] [--json] | pnpm cli twin verify <name> [--json]",
  flags: {
    only: { kind: "string", description: "Comma-separated twins to start (the clock always starts); every twin by default" },
    port: { kind: "string", description: "Port to serve the twins on; any free port by default" },
  },
  run: ({ flags, positionals }, ctx) => {
    const [action, name] = positionals;
    if (action === "up") return up(ctx, flags.only, flags.port);
    if (action === "verify") return verify(ctx, name);
    return { ok: false, message: "Use pnpm cli twin up or pnpm cli twin verify <name>.", exitCode: 2 };
  },
});
