import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve, sep } from "node:path";
import type { EgressGuard } from "./egress.ts";

export interface ExecRequest {
  readonly cmd: ReadonlyArray<string>;
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly stdin?: string;
  readonly egressTargets?: ReadonlyArray<string>;
}

export type ExecNdjsonFrame =
  | { readonly type: "started"; readonly commandId: string; readonly cmd: ReadonlyArray<string>; readonly cwd: string; readonly at: string }
  | { readonly type: "stdout"; readonly data: string }
  | { readonly type: "stderr"; readonly data: string }
  | {
      readonly type: "exit";
      readonly commandId: string;
      readonly exitCode: number | null;
      readonly success: boolean;
      readonly egressBlocked?: boolean;
      readonly blockedHost?: string;
      readonly refusalReason?: string;
      readonly durationMs: number;
    };

/** @throws {never} */
export function resolveWorkspaceCwd(workspaceDir: string, requestedCwd?: string): string | undefined {
  const root = resolve(workspaceDir);
  if (requestedCwd === undefined || requestedCwd === "") return root;
  const candidate = resolve(root, requestedCwd.replace(/^\/+/, ""));
  if (candidate === root || candidate.startsWith(`${root}${sep}`)) return candidate;
  return undefined;
}

export async function runStreamingExec(
  request: ExecRequest,
  workspaceDir: string,
  egressGuard: EgressGuard,
  now: () => number,
  onFrame: (frame: ExecNdjsonFrame) => void,
): Promise<{ readonly exitCode: number | null; readonly egressBlocked: boolean }> {
  const commandId = `cmd_${randomBytes(6).toString("hex")}`;
  const startedAtMs = now();
  const cwd = resolveWorkspaceCwd(workspaceDir, request.cwd);
  if (cwd === undefined) {
    onFrame({ type: "started", commandId, cmd: request.cmd, cwd: workspaceDir, at: new Date(startedAtMs).toISOString() });
    onFrame({ type: "stderr", data: "invalid cwd: must stay inside workspace\n" });
    onFrame({ type: "exit", commandId, exitCode: 2, success: false, durationMs: 0 });
    return { exitCode: 2, egressBlocked: false };
  }
  if (request.cmd.length === 0 || request.cmd[0] === "") {
    onFrame({ type: "started", commandId, cmd: request.cmd, cwd, at: new Date(startedAtMs).toISOString() });
    onFrame({ type: "stderr", data: "command must not be empty\n" });
    onFrame({ type: "exit", commandId, exitCode: 2, success: false, durationMs: 0 });
    return { exitCode: 2, egressBlocked: false };
  }

  onFrame({ type: "started", commandId, cmd: request.cmd, cwd, at: new Date(startedAtMs).toISOString() });

  const blocked = egressGuard.inspectCommand(request.cmd, request.egressTargets);
  if (blocked !== undefined && !blocked.allowed) {
    const line = blocked.stderrLine ?? `[box-egress] blocked outbound connection to ${blocked.host}: ${blocked.reason}\n`;
    onFrame({ type: "stderr", data: line });
    onFrame({
      type: "exit",
      commandId,
      exitCode: 7,
      success: false,
      egressBlocked: true,
      blockedHost: blocked.host,
      refusalReason: blocked.reason,
      durationMs: Math.max(0, now() - startedAtMs),
    });
    return { exitCode: 7, egressBlocked: true };
  }

  const [binary = "", ...args] = request.cmd;
  const childEnv: Record<string, string> = {
    PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
    LANG: "C.UTF-8",
    ...(request.env ?? {}),
  };

  return new Promise<{ readonly exitCode: number | null; readonly egressBlocked: boolean }>((resolvePromise) => {
    const child = spawn(binary, args, { cwd, env: childEnv, stdio: ["pipe", "pipe", "pipe"] });
    child.stdout.on("data", (chunk: Buffer) => {
      onFrame({ type: "stdout", data: chunk.toString("utf8") });
    });
    child.stderr.on("data", (chunk: Buffer) => {
      onFrame({ type: "stderr", data: chunk.toString("utf8") });
    });
    child.on("error", (err) => {
      onFrame({ type: "stderr", data: `${err.message}\n` });
      onFrame({
        type: "exit",
        commandId,
        exitCode: 127,
        success: false,
        durationMs: Math.max(0, now() - startedAtMs),
      });
      resolvePromise({ exitCode: 127, egressBlocked: false });
    });
    child.on("close", (code) => {
      const exitCode = code ?? 1;
      onFrame({
        type: "exit",
        commandId,
        exitCode,
        success: exitCode === 0,
        durationMs: Math.max(0, now() - startedAtMs),
      });
      resolvePromise({ exitCode, egressBlocked: false });
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(request.stdin);
  });
}
