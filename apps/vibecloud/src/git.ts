import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { callControlTool, type FetchLike } from "./client.ts";
import { allowedGitHosts, hostKeyOf, loadSession, saveSession } from "./config.ts";

const execFileAsync = promisify(execFile);

export interface GitRunResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface GitCredentialFields {
  readonly protocol?: string;
  readonly host?: string;
  readonly path?: string;
  readonly username?: string;
  readonly password?: string;
}

export interface PushOptions {
  readonly dir: string;
  readonly org?: string;
  readonly project?: string;
  readonly name?: string;
  readonly branch?: string;
  readonly remoteName?: string;
  readonly configDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: FetchLike;
}

export interface PushResult {
  readonly org: string;
  readonly project: string;
  readonly name: string;
  readonly branch: string;
  readonly commitSha: string;
  readonly remoteName: string;
  readonly remoteUrl: string;
  readonly projectUrl: string;
  readonly previewUrl: string;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

export async function runGit(
  args: readonly string[],
  cwd: string,
  extraEnv?: Readonly<Record<string, string | undefined>>,
): Promise<GitRunResult> {
  try {
    const { stdout, stderr } = await execFileAsync("git", [...args], {
      cwd,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", ...extraEnv },
      maxBuffer: 16 * 1024 * 1024,
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const err = error as { readonly code?: number | string; readonly stdout?: string; readonly stderr?: string; readonly message?: string };
    return {
      code: typeof err.code === "number" ? err.code : 1,
      stdout: typeof err.stdout === "string" ? err.stdout : "",
      stderr: typeof err.stderr === "string" ? err.stderr : (err.message ?? String(error)),
    };
  }
}

export function slugifyName(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return cleaned === "" ? "app" : cleaned;
}

export function parseGitCredentialInput(stdinText: string): GitCredentialFields {
  const out: Record<string, string> = {};
  for (const rawLine of stdinText.split(/\r?\n/)) {
    if (rawLine === "") break;
    const eq = rawLine.indexOf("=");
    if (eq <= 0) continue;
    const key = rawLine.slice(0, eq).trim();
    const val = rawLine.slice(eq + 1);
    if (key === "protocol" || key === "host" || key === "path" || key === "username" || key === "password") {
      out[key] = val;
    }
  }
  return out;
}

export function formatGitCredentialOutput(fields: GitCredentialFields): string {
  const lines: string[] = [];
  if (fields.protocol !== undefined) lines.push(`protocol=${fields.protocol}`);
  if (fields.host !== undefined) lines.push(`host=${fields.host}`);
  if (fields.username !== undefined) lines.push(`username=${fields.username}`);
  if (fields.password !== undefined) lines.push(`password=${fields.password}`);
  return lines.length === 0 ? "" : `${lines.join("\n")}\n\n`;
}

function parseGitRepoPath(rawPath: string | undefined, fallbackOrg?: string): { readonly org?: string; readonly project?: string } {
  if (rawPath === undefined || rawPath === "") return { org: fallbackOrg };
  const cleaned = rawPath.replace(/^\/+/, "").replace(/^git\//, "").replace(/\.git$/, "");
  const parts = cleaned.split("/").filter((part) => part !== "");
  if (parts.length >= 2) return { org: parts[0], project: parts[1] };
  return { org: fallbackOrg, project: parts[0] };
}

async function mintRepoToken(
  controlUrl: string,
  accessToken: string,
  coords: { readonly org?: string; readonly project?: string; readonly host?: string; readonly path?: string },
  fetchImpl?: FetchLike,
): Promise<string | undefined> {
  const fetcher = fetchImpl ?? fetch;
  try {
    const response = await fetcher(`${controlUrl}/api/v1/git/repo-token`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        ...(coords.org === undefined ? {} : { org: coords.org }),
        ...(coords.project === undefined ? {} : { project: coords.project }),
        ...(coords.host === undefined ? {} : { host: coords.host }),
        ...(coords.path === undefined ? {} : { path: coords.path }),
      }),
    });
    if (!response.ok) return undefined;
    const raw = JSON.parse(await response.text()) as unknown;
    const rec = asRecord(raw);
    const val = rec?.kind === "done" ? asRecord(rec.value) : rec;
    return asString(val?.token) ?? asString(val?.password);
  } catch {
    return undefined;
  }
}

export async function handleGitCredential(
  action: "get" | "store" | "erase",
  stdinText: string,
  options: {
    readonly configDir?: string;
    readonly env?: Readonly<Record<string, string | undefined>>;
    readonly fetchImpl?: FetchLike;
  } = {},
): Promise<string> {
  if (action !== "get") return "";
  const request = parseGitCredentialInput(stdinText);
  if (request.host === undefined || request.host === "") return "";
  const session = loadSession(options.configDir, options.env);
  if (session === undefined) return "";
  const allowed = allowedGitHosts(session);
  if (!allowed.has(request.host.toLowerCase())) return "";

  const coords = parseGitRepoPath(request.path, session.user?.org);
  const minted = await mintRepoToken(
    session.controlUrl,
    session.accessToken,
    { org: coords.org, project: coords.project, host: request.host, path: request.path },
    options.fetchImpl,
  );
  const token = minted ?? session.accessToken;
  return formatGitCredentialOutput({
    protocol: request.protocol ?? "https",
    host: request.host,
    username: "vibecloud",
    password: token,
  });
}

export async function pushRepository(options: PushOptions): Promise<PushResult> {
  const env = options.env ?? process.env;
  const session = loadSession(options.configDir, env);
  if (session === undefined) throw new Error("Not signed in. Run `vibecloud login` first.");

  const top = await runGit(["rev-parse", "--show-toplevel"], options.dir);
  if (top.code !== 0) throw new Error(`Not a git repository: ${options.dir}`);
  const repoRoot = top.stdout.trim();

  const branchRes = await runGit(["rev-parse", "--abbrev-ref", "HEAD"], repoRoot);
  if (branchRes.code !== 0) throw new Error("Repository has no commits yet. Make an initial commit before pushing.");
  const branch = options.branch?.trim() || branchRes.stdout.trim();

  const shaRes = await runGit(["rev-parse", "HEAD"], repoRoot);
  if (shaRes.code !== 0) throw new Error("Repository has no HEAD commit to push.");
  const commitSha = shaRes.stdout.trim();

  const name = options.name?.trim() || path.basename(repoRoot);
  const projectSlug = options.project?.trim() || slugifyName(name);
  const orgSlug = options.org?.trim() || session.user?.org || "default";

  let resolved = await callControlTool<Record<string, unknown>>(
    session.controlUrl,
    session.accessToken,
    "projects_create",
    { org: orgSlug, project: projectSlug, origin: "Imported", name },
    { fetchImpl: options.fetchImpl },
  );
  if (!resolved.ok && (resolved.status === 409 || resolved.status === 422)) {
    resolved = await callControlTool<Record<string, unknown>>(
      session.controlUrl,
      session.accessToken,
      "projects_readProject",
      { org: orgSlug, project: projectSlug },
      { fetchImpl: options.fetchImpl },
    );
  }
  if (!resolved.ok) throw new Error(`Failed to resolve VibeCloud project: ${resolved.error}`);

  const val = asRecord(resolved.value) ?? {};
  const finalOrg = asString(val.org) ?? orgSlug;
  const finalProject = asString(val.project) ?? projectSlug;
  const remoteUrl = asString(val.remoteUrl) ?? `${session.controlUrl}/git/${finalOrg}/${finalProject}.git`;
  const projectUrl = asString(val.projectUrl) ?? `${session.controlUrl}/${finalOrg}/${finalProject}`;
  const previewUrl = asString(val.previewUrl) ?? `https://${finalOrg}--${finalProject}.preview.vibecloud.dev`;
  const mintedToken = asString(val.gitToken)
    ?? (await mintRepoToken(session.controlUrl, session.accessToken, { org: finalOrg, project: finalProject }, options.fetchImpl))
    ?? session.accessToken;
  const gitToken = mintedToken;

  const remoteName = options.remoteName?.trim() || "vibecloud";
  const existingRemote = await runGit(["remote", "get-url", remoteName], repoRoot);
  const setRemote = existingRemote.code === 0
    ? await runGit(["remote", "set-url", remoteName, remoteUrl], repoRoot)
    : await runGit(["remote", "add", remoteName, remoteUrl], repoRoot);
  if (setRemote.code !== 0) throw new Error(`Failed to configure git remote '${remoteName}': ${setRemote.stderr.trim()}`);

  const remoteHost = hostKeyOf(remoteUrl);
  if (remoteHost !== undefined) {
    const knownHosts = new Set(session.gitHosts ?? []);
    if (!knownHosts.has(remoteHost)) {
      knownHosts.add(remoteHost);
      saveSession({ ...session, gitHosts: [...knownHosts] }, options.configDir, env);
    }
  }

  const pushed = await runGit(
    ["-c", `http.extraHeader=Authorization: Bearer ${gitToken}`, "push", "-u", remoteName, `${branch}:${branch}`],
    repoRoot,
  );
  if (pushed.code !== 0) throw new Error(`git push failed: ${pushed.stderr.trim() || pushed.stdout.trim()}`);

  return {
    org: finalOrg,
    project: finalProject,
    name,
    branch,
    commitSha,
    remoteName,
    remoteUrl,
    projectUrl,
    previewUrl,
  };
}
