import { callControlTool, streamControlTool, type FetchLike, type StreamCallbacks, type StreamedRunResult } from "./client.ts";
import { loadSession } from "./config.ts";

export interface ContainerRunOptions extends StreamCallbacks {
  readonly mode: "run" | "exec";
  readonly command: readonly string[];
  readonly org?: string;
  readonly project?: string;
  readonly threadId?: string;
  readonly cwd?: string;
  readonly watch?: boolean;
  readonly configDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: FetchLike;
}

export interface ContainerStatusOptions {
  readonly org?: string;
  readonly project?: string;
  readonly configDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: FetchLike;
}

export interface ContainerLogsOptions extends StreamCallbacks {
  readonly org?: string;
  readonly project?: string;
  readonly runId?: string;
  readonly tail?: number;
  readonly configDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: FetchLike;
}

export async function runInContainer(options: ContainerRunOptions): Promise<StreamedRunResult> {
  if (options.command.length === 0) throw new Error("Provide a command to run inside the container.");
  const session = loadSession(options.configDir, options.env);
  if (session === undefined) throw new Error("Not signed in. Run `vibecloud login` first.");
  const toolName = options.mode === "exec" ? "containers_exec" : "containers_run";
  return streamControlTool(
    session.controlUrl,
    session.accessToken,
    toolName,
    {
      command: options.command.join(" "),
      argv: [...options.command],
      ...(options.org === undefined ? {} : { org: options.org }),
      ...(options.project === undefined ? {} : { project: options.project }),
      ...(options.threadId === undefined ? {} : { threadId: options.threadId }),
      ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
      ...(options.watch === true ? { watch: true } : {}),
    },
    {
      onStdout: options.onStdout,
      onStderr: options.onStderr,
      onUrl: options.onUrl,
      fetchImpl: options.fetchImpl,
    },
  );
}

export async function getContainerStatus(options: ContainerStatusOptions = {}): Promise<Record<string, unknown>> {
  const session = loadSession(options.configDir, options.env);
  if (session === undefined) throw new Error("Not signed in. Run `vibecloud login` first.");
  const outcome = await callControlTool<Record<string, unknown>>(
    session.controlUrl,
    session.accessToken,
    "containers_status",
    {
      ...(options.org === undefined ? {} : { org: options.org }),
      ...(options.project === undefined ? {} : { project: options.project }),
    },
    { fetchImpl: options.fetchImpl },
  );
  if (!outcome.ok) throw new Error(`Failed to fetch status: ${outcome.error}`);
  return outcome.value;
}

export async function getContainerLogs(options: ContainerLogsOptions = {}): Promise<StreamedRunResult> {
  const session = loadSession(options.configDir, options.env);
  if (session === undefined) throw new Error("Not signed in. Run `vibecloud login` first.");
  return streamControlTool(
    session.controlUrl,
    session.accessToken,
    "containers_logs",
    {
      ...(options.org === undefined ? {} : { org: options.org }),
      ...(options.project === undefined ? {} : { project: options.project }),
      ...(options.runId === undefined ? {} : { runId: options.runId }),
      ...(options.tail === undefined ? {} : { tail: options.tail }),
    },
    {
      onStdout: options.onStdout,
      onStderr: options.onStderr,
      onUrl: options.onUrl,
      fetchImpl: options.fetchImpl,
    },
  );
}
