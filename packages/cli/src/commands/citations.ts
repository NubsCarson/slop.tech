import fs from "node:fs";
import path from "node:path";
import { readSpecs } from "vibestack/formal";
import { defineCommand } from "../runner.ts";

const QUOTED_HEADING = '(?:[^"]|"(?=[^\\s"\';),`])[^"]*")+';
const CITATION = new RegExp(`(?<![\\w/.-])(spec\\/(?:[A-Za-z0-9]+\\/)*[A-Za-z0-9]+\\.md), "(${QUOTED_HEADING})"`, "g");
const TEST_FILE = /^(?:apps|packages)\/[^/]+\/(?:test|deploy)\/(?:.+\/)?[^/]+\.test\.(?:[mc]?tsx?|vibex?)$/;
const OPENS = /^(\s*)(describe|it|test)(?:\.[A-Za-z]+)*\(\s*(?:(["'`])|([A-Za-z_$][\w$]*)\s*,)/;
const NAMED = /^\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(["'`])/;
const SKIPPED = /^(?:node_modules|dist|gen|generated|\..*)$/;

interface Report {
  readonly files: number;
  readonly tests: number;
  readonly dangling: readonly string[];
  readonly uncited: readonly string[];
}

const ours = (rootDir: string, file: string) => {
  const [container, name] = file.split("/");
  const manifest = path.join(rootDir, container, name, "package.json");
  if (!fs.existsSync(manifest)) return false;
  const parsed: unknown = JSON.parse(fs.readFileSync(manifest, "utf8"));
  return typeof parsed === "object" && parsed !== null && "name" in parsed && typeof parsed.name === "string" && parsed.name.startsWith("@vc/");
};

function testFiles(rootDir: string): readonly string[] {
  const found: string[] = [];
  const walk = (rel: string) => {
    for (const entry of fs.readdirSync(path.join(rootDir, rel), { withFileTypes: true })) {
      if (SKIPPED.test(entry.name)) continue;
      const next = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(next);
      else if (TEST_FILE.test(next) && ours(rootDir, next)) found.push(next);
    }
  };
  for (const container of ["apps", "packages"]) if (fs.existsSync(path.join(rootDir, container))) walk(container);
  return found.sort();
}

function literalAt(line: string, start: number, quote: string): string | undefined {
  let out = "";
  for (let i = start; i < line.length; i++) {
    const char = line[i];
    if (char === "\\") {
      out += line[i + 1] ?? "";
      i++;
      continue;
    }
    if (char === quote) return out;
    out += char;
  }
  return undefined;
}

function headingsOf(rootDir: string): ReadonlySet<string> {
  const valid = new Set<string>();
  for (const spec of readSpecs(rootDir)) {
    for (const story of spec.stories) valid.add(`${spec.file}\0${story.title}`);
    for (const rule of spec.rules) valid.add(`${spec.file}\0${rule.key.slice(rule.story.length + 3)}`);
  }
  return valid;
}

function readFile(file: string, text: string, valid: ReadonlySet<string>) {
  const lines = text.split("\n");
  const named = new Map<string, string>();
  const dangling: string[] = [];
  const uncited: string[] = [];
  let tests = 0;
  const expand = (value: string, depth = 0): string =>
    depth > 8 ? value : value.replace(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g, (whole, name: string) => (named.has(name) ? expand(named.get(name)!, depth + 1) : whole));
  const cites = (value: string) => new RegExp(CITATION.source).test(expand(value));
  const open: Array<{ readonly indent: number; readonly cited: boolean }> = [];
  lines.forEach((line, index) => {
    for (const [, spec, heading] of line.replaceAll('\\"', '"').matchAll(CITATION)) {
      if (!valid.has(`${spec}\0${heading}`)) dangling.push(`${file}:${index + 1}  ${spec}, "${heading}"`);
    }
    const constant = NAMED.exec(line);
    if (constant) {
      const value = literalAt(line, constant[0].length, constant[2]);
      if (value !== undefined) named.set(constant[1], value);
    }
    const indent = /^\s*/.exec(line)![0].length;
    while (open.length > 0 && indent <= open.at(-1)!.indent && /^\s*\}\)/.test(line)) open.pop();
    const call = OPENS.exec(line);
    if (!call) return;
    const title = call[3] === undefined ? (named.get(call[4]) ?? "") : (literalAt(line, call[0].length, call[3]) ?? "");
    const cited = cites(title) || open.some((d) => d.cited);
    if (call[2] === "describe") {
      open.push({ indent: call[1].length, cited });
      return;
    }
    tests++;
    if (!cited) uncited.push(`${file}:${index + 1}`);
  });
  return { tests, dangling, uncited };
}

export function checkCitations(rootDir: string): Report {
  const valid = headingsOf(rootDir);
  const files = testFiles(rootDir);
  const read = files.map((file) => readFile(file, fs.readFileSync(path.join(rootDir, file), "utf8"), valid));
  return {
    files: files.length,
    tests: read.reduce((sum, r) => sum + r.tests, 0),
    dangling: read.flatMap((r) => r.dangling),
    uncited: read.flatMap((r) => r.uncited),
  };
}

export const citationsCommand = defineCommand({
  name: "citations",
  summary: "Check that every test of a @vc/* package, in test/ or deploy/, cites a story or rule that exists",
  usage: "pnpm cli citations [--json]",
  run: (_args, ctx) => {
    const report = checkCitations(ctx.rootDir);
    const lines = [
      `${String(report.tests)} tests in ${String(report.files)} files`,
      ...(report.dangling.length > 0 ? [`${String(report.dangling.length)} citations name no story or rule:`, ...report.dangling.map((at) => `  ${at}`)] : []),
      ...(report.uncited.length > 0 ? [`${String(report.uncited.length)} tests cite no story or rule:`, ...report.uncited.map((at) => `  ${at}`)] : []),
    ];
    if (report.dangling.length > 0 || report.uncited.length > 0) return { ok: false, message: lines.join("\n"), data: report };
    return { ok: true, data: report, lines };
  },
});
