export const TRIAL_EGRESS_ALLOWLIST: ReadonlyArray<string> = [
  "registry.npmjs.org",
  "registry.yarnpkg.com",
  "pypi.org",
  "files.pythonhosted.org",
  "crates.io",
  "static.crates.io",
  "github.com",
  "api.github.com",
  "objects.githubusercontent.com",
  "codeload.github.com",
  "api.anthropic.com",
  "api.openai.com",
  "generativelanguage.googleapis.com",
  "api.x.ai",
  "127.0.0.1",
  "localhost",
];

export interface EgressPolicy {
  readonly mode: "open" | "allowlist";
  readonly allow?: ReadonlyArray<string>;
}

export interface EgressDecision {
  readonly allowed: boolean;
  readonly host: string;
  readonly mode: "open" | "allowlist";
  readonly reason: string;
  readonly stderrLine?: string;
}

export interface EgressAuditEntry {
  readonly host: string;
  readonly allowed: boolean;
  readonly mode: "open" | "allowlist";
  readonly reason: string;
  readonly at: string;
  readonly command?: string;
}

export interface EgressGuard {
  readonly policy: EgressPolicy;
  readonly checkHost: (rawHostOrUrl: string, command?: string) => EgressDecision;
  readonly inspectCommand: (cmd: ReadonlyArray<string>, extraTargets?: ReadonlyArray<string>) => EgressDecision | undefined;
  readonly logs: () => ReadonlyArray<EgressAuditEntry>;
}

/** @throws {never} */
export function normalizeHost(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "") return "";
  try {
    const parsed = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    return parsed.hostname.toLowerCase();
  } catch {
    return trimmed.replace(/^https?:\/\//, "").split("/")[0]?.split(":")[0] ?? "";
  }
}

function hostMatchesAllowlist(host: string, allowlist: ReadonlyArray<string>): boolean {
  for (const entry of allowlist) {
    const rule = entry.trim().toLowerCase();
    if (rule === "") continue;
    if (rule.startsWith("*.")) {
      const suffix = rule.slice(1);
      if (host.endsWith(suffix) || host === rule.slice(2)) return true;
    } else if (host === rule) {
      return true;
    }
  }
  return false;
}

/** @throws {never} */
export function extractHostsFromCommand(cmd: ReadonlyArray<string>, extraTargets?: ReadonlyArray<string>): ReadonlyArray<string> {
  const found = new Set<string>();
  const joined = cmd.join(" ");
  const urlPattern = /https?:\/\/([^\s/'":;)]+)/gi;
  let match = urlPattern.exec(joined);
  while (match !== null) {
    const h = normalizeHost(match[1] ?? "");
    if (h !== "") found.add(h);
    match = urlPattern.exec(joined);
  }
  const toolHostPattern = /\b(?:curl|wget|nc|ncat|ssh|scp|ftp)\b[^\n;|&]*?\s+([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)/gi;
  match = toolHostPattern.exec(joined);
  while (match !== null) {
    const h = normalizeHost(match[1] ?? "");
    if (h !== "") found.add(h);
    match = toolHostPattern.exec(joined);
  }
  for (const extra of extraTargets ?? []) {
    const h = normalizeHost(extra);
    if (h !== "") found.add(h);
  }
  return [...found];
}

/** @throws {never} */
export function createEgressGuard(
  policy: EgressPolicy,
  now: () => number = () => Date.now(),
  maxEntries = 200,
): EgressGuard {
  const allowlist = policy.allow ?? TRIAL_EGRESS_ALLOWLIST;
  const ring: Array<EgressAuditEntry> = [];

  function record(entry: EgressAuditEntry): void {
    ring.push(entry);
    if (ring.length > maxEntries) ring.shift();
  }

  function checkHost(rawHostOrUrl: string, command?: string): EgressDecision {
    const host = normalizeHost(rawHostOrUrl);
    const at = new Date(now()).toISOString();
    if (host === "") {
      const decision: EgressDecision = {
        allowed: false,
        host: "",
        mode: policy.mode,
        reason: "empty destination host",
        stderrLine: "[box-egress] blocked outbound connection to <empty>: empty destination host\n",
      };
      record({ host: "", allowed: false, mode: policy.mode, reason: decision.reason, at, ...(command === undefined ? {} : { command }) });
      return decision;
    }
    if (policy.mode === "open") {
      const decision: EgressDecision = { allowed: true, host, mode: "open", reason: "open egress policy" };
      record({ host, allowed: true, mode: "open", reason: decision.reason, at, ...(command === undefined ? {} : { command }) });
      return decision;
    }
    const allowed = hostMatchesAllowlist(host, allowlist);
    const reason = allowed
      ? `host ${host} matches trial allowlist`
      : `trial outbound egress allows only package registries, GitHub, and agent vendor APIs; host ${host} is not on the allowlist`;
    const stderrLine = allowed ? undefined : `[box-egress] blocked outbound connection to ${host}: ${reason}\n`;
    record({ host, allowed, mode: "allowlist", reason, at, ...(command === undefined ? {} : { command }) });
    return { allowed, host, mode: "allowlist", reason, ...(stderrLine === undefined ? {} : { stderrLine }) };
  }

  function inspectCommand(cmd: ReadonlyArray<string>, extraTargets?: ReadonlyArray<string>): EgressDecision | undefined {
    const commandStr = cmd.join(" ");
    const hosts = extractHostsFromCommand(cmd, extraTargets);
    for (const host of hosts) {
      const decision = checkHost(host, commandStr);
      if (!decision.allowed) return decision;
    }
    return undefined;
  }

  return {
    policy,
    checkHost,
    inspectCommand,
    logs: () => [...ring],
  };
}
