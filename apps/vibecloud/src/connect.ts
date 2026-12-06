import fs from "node:fs";
import path from "node:path";
import { normalizeUrl } from "./config.ts";

export const SUPPORTED_AGENTS = ["claude", "codex", "antigravity", "grok", "muse"] as const;
export type AgentName = (typeof SUPPORTED_AGENTS)[number];

const AGENTS_START = "<!-- >>> vibecloud >>> -->";
const AGENTS_END = "<!-- <<< vibecloud <<< -->";
const CODEX_START = "# >>> vibecloud mcp >>>";
const CODEX_END = "# <<< vibecloud mcp <<<";

export interface PlannedWrite {
  readonly path: string;
  readonly kind: "mcp" | "skill" | "agents";
  readonly changed: boolean;
  readonly content: string;
}

export interface ConnectResult {
  readonly agents: readonly AgentName[];
  readonly controlUrl: string;
  readonly mcpUrl: string;
  readonly dir: string;
  readonly dryRun: boolean;
  readonly files: readonly PlannedWrite[];
}

export function isAgentName(value: string): value is AgentName {
  return (SUPPORTED_AGENTS as readonly string[]).includes(value);
}

function mergeMcpJson(existing: string | undefined, mcpUrl: string): string {
  let root: Record<string, unknown> = {};
  if (existing !== undefined && existing.trim() !== "") {
    const parsed = JSON.parse(existing) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error("Existing MCP config is not a JSON object.");
    }
    root = { ...(parsed as Record<string, unknown>) };
  }
  const existingServers = typeof root.mcpServers === "object" && root.mcpServers !== null && !Array.isArray(root.mcpServers)
    ? { ...(root.mcpServers as Record<string, unknown>) }
    : {};
  existingServers.vibecloud = { type: "http", url: mcpUrl };
  root.mcpServers = existingServers;
  return `${JSON.stringify(root, null, 2)}\n`;
}

function upsertMarkedBlock(existing: string | undefined, startMarker: string, endMarker: string, blockBody: string): string {
  const fullBlock = `${startMarker}\n${blockBody.trimEnd()}\n${endMarker}`;
  if (existing === undefined || existing === "") return `${fullBlock}\n`;
  const startIdx = existing.indexOf(startMarker);
  const endIdx = existing.indexOf(endMarker);
  if (startIdx >= 0 && endIdx > startIdx) {
    const before = existing.slice(0, startIdx);
    const after = existing.slice(endIdx + endMarker.length);
    return `${before}${fullBlock}${after}`;
  }
  const sep = existing.endsWith("\n") ? "\n" : "\n\n";
  return `${existing}${sep}${fullBlock}\n`;
}

function renderCodexBlock(mcpUrl: string): string {
  return [
    "[mcp_servers.vibecloud]",
    `url = ${JSON.stringify(mcpUrl)}`,
  ].join("\n");
}

function renderSkillMarkdown(controlUrl: string, mcpUrl: string): string {
  return [
    "---",
    "name: vibecloud",
    "description: Build, preview, run heavy checks, and hand off work on VibeCloud through MCP and the vibecloud CLI.",
    "---",
    "",
    "# VibeCloud",
    "",
    `- Control URL: \`${controlUrl}\``,
    `- Remote MCP endpoint: \`${mcpUrl}\``,
    "",
    "## Allowed agent actions (via VibeCloud MCP)",
    "- Create a project, edit the PRD, start and stop threads, read checks, open a preview, ask for production, and read usage.",
    "- Approvals, payments, keys, member changes, settings, store builds, store submissions, and device sessions always open the browser for the human builder.",
    "",
    "## Heavy commands and handoff",
    "- Run heavy installs, checks, builds, tests, and dev servers in the project's cloud container via `vibecloud run <command...>`.",
    "- Hand off current branch, uncommitted changes, and a note to the cloud via `vibecloud handoff --note \"...\"`.",
    "",
  ].join("\n");
}

function renderAgentsBlock(controlUrl: string, mcpUrl: string): string {
  return [
    "## VibeCloud",
    "",
    `Connected to VibeCloud (\`${controlUrl}\`, MCP: \`${mcpUrl}\`).`,
    "- Use the VibeCloud MCP server to create projects, edit PRDs, manage threads, read checks, open previews, request production, and read usage.",
    "- Run heavy commands (`pnpm install`, `pnpm check`, builds, tests, dev servers) in the project container with `vibecloud run <command...>`.",
    "- Hand off active branch and uncommitted changes to the cloud with `vibecloud handoff --note \"...\"`.",
    "- Never attempt approvals, payments, keys, member changes, settings, or store releases from the agent: direct the user to the browser link.",
  ].join("\n");
}

function mcpConfigTarget(dir: string, agent: AgentName): { readonly filePath: string; readonly format: "json" | "toml" } {
  if (agent === "claude") return { filePath: path.join(dir, ".mcp.json"), format: "json" };
  if (agent === "codex") return { filePath: path.join(dir, ".codex", "config.toml"), format: "toml" };
  if (agent === "antigravity") return { filePath: path.join(dir, ".antigravity", "mcp.json"), format: "json" };
  if (agent === "grok") return { filePath: path.join(dir, ".grok", "mcp.json"), format: "json" };
  return { filePath: path.join(dir, ".muse", "mcp.json"), format: "json" };
}

function readExisting(filePath: string): string | undefined {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : undefined;
}

export function connectAgents(options: {
  readonly agents: readonly AgentName[];
  readonly dir: string;
  readonly controlUrl: string;
  readonly dryRun?: boolean;
}): ConnectResult {
  const uniqueAgents = [...new Set(options.agents)];
  if (uniqueAgents.length === 0) throw new Error("Specify at least one agent (claude, codex, antigravity, grok, muse) or --all.");
  const controlUrl = normalizeUrl(options.controlUrl);
  const mcpUrl = `${controlUrl}/mcp`;
  const dir = path.resolve(options.dir);
  const dryRun = options.dryRun === true;
  const writes: PlannedWrite[] = [];

  for (const agent of uniqueAgents) {
    const target = mcpConfigTarget(dir, agent);
    const prev = readExisting(target.filePath);
    const next = target.format === "toml"
      ? upsertMarkedBlock(prev, CODEX_START, CODEX_END, renderCodexBlock(mcpUrl))
      : mergeMcpJson(prev, mcpUrl);
    writes.push({ path: target.filePath, kind: "mcp", changed: prev !== next, content: next });
  }

  const skillPath = path.join(dir, ".agents", "skills", "vibecloud", "SKILL.md");
  const prevSkill = readExisting(skillPath);
  const nextSkill = renderSkillMarkdown(controlUrl, mcpUrl);
  writes.push({ path: skillPath, kind: "skill", changed: prevSkill !== nextSkill, content: nextSkill });

  const agentsMdPath = path.join(dir, "AGENTS.md");
  const prevAgents = readExisting(agentsMdPath);
  const nextAgents = upsertMarkedBlock(prevAgents, AGENTS_START, AGENTS_END, renderAgentsBlock(controlUrl, mcpUrl));
  writes.push({ path: agentsMdPath, kind: "agents", changed: prevAgents !== nextAgents, content: nextAgents });

  if (!dryRun) {
    for (const write of writes) {
      if (!write.changed) continue;
      fs.mkdirSync(path.dirname(write.path), { recursive: true });
      fs.writeFileSync(write.path, write.content, "utf8");
    }
  }

  return { agents: uniqueAgents, controlUrl, mcpUrl, dir, dryRun, files: writes };
}
