// spec/delivery/index.md, "Story: Nothing is lost and nothing is taken twice"; spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"; spec/billing/index.md, "Story: Never be surprised by a bill"; spec/identity/index.md, "Story: Work as a team"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { assert, it } from "@effect/vitest"
import type { InstanceKey, OrgId, PersonId, ProjectId } from "@vc/kit"
import { Schema } from "effect"
import {
  MeterFrame,
  normalizeCellState,
  OrgFrame,
  PrdFrame,
  ProjectsFrame,
  RunningFrame,
  WaitingFrame,
} from "../src/frames.vibe"
import { listUrl, normalizeListEnvelope } from "../src/lists.vibe"

const repoRoot = path.resolve(import.meta.dirname, "../../..")
const areas = [
  "identity",
  "billing",
  "keys",
  "projects",
  "hosting",
  "containers",
  "cache",
  "checks",
  "chat",
  "handoff",
  "agents",
  "approvals",
  "swarm",
  "prd",
  "review",
  "builds",
] as const

const walkFiles = (dir: string): ReadonlyArray<string> =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return walkFiles(full)
    return /\.(ts|tsx|vibe)$/.test(entry.name) ? [full] : []
  })

const loadControlRegistry = () => {
  const tools = new Set<string>()
  const hostPairs = new Set<string>()
  for (const area of areas) {
    const genDir = path.join(repoRoot, "packages", area, "gen")
    for (const file of readdirSync(genDir)) {
      if (!file.endsWith(".ts") || file.startsWith("_") || file.endsWith(".conformance.ts")) continue
      const content = readFileSync(path.join(genDir, file), "utf8")
      for (const match of content.matchAll(/"fullName":"([^"]+)"/g)) {
        const name = match[1]
        if (name) tools.add(name)
      }
    }
    const srcDir = path.join(repoRoot, "packages", area, "src")
    for (const file of readdirSync(srcDir)) {
      if (!/\.(vibe|ts)$/.test(file)) continue
      const content = readFileSync(path.join(srcDir, file), "utf8")
      for (const match of content.matchAll(/cell:\s*"(org|project|thread|container|person|cache|platform)"/g)) {
        const kind = match[1]
        if (kind) hostPairs.add(`${kind}:${area}`)
      }
    }
  }
  return { tools, hostPairs }
}

const isIdPrefix = (token: string) => /^(?:org|prj|thr|per|ask|key|run|cnt)_/.test(token)

it(`Web tool names and watch targets match Control's real 187-tool and 16-area host registry (spec/delivery/index.md, "Story: Nothing is lost and nothing is taken twice"; spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it")`, () => {
  const { tools, hostPairs } = loadControlRegistry()
  assert.strictEqual(tools.size, 187)
  assert.isAtLeast(hostPairs.size, 16)

  const webSrc = path.join(repoRoot, "apps/web/src")
  const unknownTools: Array<string> = []
  const invalidWatches: Array<string> = []
  let checkedToolRefs = 0
  let checkedWatchRefs = 0

  for (const file of walkFiles(webSrc)) {
    const rel = path.relative(repoRoot, file)
    const content = readFileSync(file, "utf8")
    for (const match of content.matchAll(/["']([a-z]+_[a-zA-Z0-9_]+)["']/g)) {
      const token = match[1]
      if (!token || isIdPrefix(token)) continue
      checkedToolRefs += 1
      if (!tools.has(token)) unknownTools.push(`${rel}: ${token}`)
    }
    for (const match of content.matchAll(/cell:\s*\{\s*kind:\s*"([^"]+)"[^}]*\},\s*area:\s*"([^"]+)"/g)) {
      const kind = match[1]
      const area = match[2]
      if (!kind || !area) continue
      checkedWatchRefs += 1
      const pair = `${kind}:${area}`
      if (!hostPairs.has(pair)) invalidWatches.push(`${rel}: ${pair}`)
    }
  }

  assert.isAbove(checkedToolRefs, 40)
  assert.isAbove(checkedWatchRefs, 10)
  assert.deepStrictEqual(unknownTools, [], `non-existent tool names in apps/web/src: ${unknownTools.join(", ")}`)
  assert.deepStrictEqual(invalidWatches, [], `invalid (cell.kind, area) watch pairs in apps/web/src: ${invalidWatches.join(", ")}`)

  const deviceSource = readFileSync(path.join(webSrc, "screens/public/device.vibe"), "utf8")
  assert.include(deviceSource, '"handoff_confirmCode"')
  assert.match(deviceSource, /org:\s*target\.org/)
  assert.match(deviceSource, /project:\s*target\.project/)
  assert.match(deviceSource, /thread:\s*target\.thread/)
})

it(`Web list URLs, Control D1 list envelopes, and Quint Org/Wallet cell states decode cleanly (spec/billing/index.md, "Story: Never be surprised by a bill"; spec/identity/index.md, "Story: Work as a team")`, () => {
  const controlLists = readFileSync(path.join(repoRoot, "apps/control/src/lists.vibe"), "utf8")
  const org = "org_01J00000000000000000000001" as OrgId
  const project = "prj_01J00000000000000000000001" as ProjectId
  const person = "per_01J00000000000000000000001" as PersonId

  const urls = [
    listUrl("https://vibecloud.example", { kind: "projects", org }),
    listUrl("https://vibecloud.example", { kind: "running", org, project }),
    listUrl("https://vibecloud.example", { kind: "waiting", org, person }),
    listUrl("https://vibecloud.example", { kind: "sections", org, project }),
  ]
  for (const raw of urls) {
    const parsed = new URL(raw)
    const kind = parsed.pathname.split("/").pop() ?? ""
    assert.include(controlLists, `"${kind}"`)
    assert.strictEqual(parsed.searchParams.get("org"), org)
  }

  const projectsFrame = normalizeListEnvelope("projects", {
    kind: "projects",
    org,
    items: [{ project_id: "harbor", name: "Harbor Booking", slug: "harbor", data: { running: 2, waiting: 1 } }],
    limit: 50,
    offset: 0,
  }, 1)
  assert.deepStrictEqual(Schema.decodeUnknownSync(ProjectsFrame)(projectsFrame.state), {
    projects: [{ id: "harbor", name: "Harbor Booking", running: 2, waiting: 1 }],
  })

  const runningFrame = normalizeListEnvelope("running", {
    kind: "running",
    org,
    items: [{ container_id: "c1", status: "running", data: { thread: "t1", title: "Refund flow", harness: "Claude Code", where: "Cloud box", minutes: 4 } }],
    limit: 50,
    offset: 0,
  }, 1)
  assert.deepStrictEqual(Schema.decodeUnknownSync(RunningFrame)(runningFrame.state), {
    running: [{ thread: "t1", title: "Refund flow", harness: "Claude Code", where: "Cloud box", minutes: 4 }],
  })

  const waitingFrame = normalizeListEnvelope("waiting", {
    kind: "waiting",
    org,
    items: [{ ask_id: "ask-1", ask_kind: "deploy", project_id: "harbor", data: { title: "Approve deploy", minutesAgo: 3 } }],
    limit: 50,
    offset: 0,
  }, 1)
  assert.deepStrictEqual(Schema.decodeUnknownSync(WaitingFrame)(waitingFrame.state), {
    waiting: [{ id: "ask-1", title: "Approve deploy", project: "harbor", minutesAgo: 3 }],
  })

  const sectionsFrame = normalizeListEnvelope("sections", {
    kind: "sections",
    org,
    items: [{ section_id: "deposits", title: "Deposits", data: { links: [{ spec: "payments", story: "s4" }] } }],
    limit: 50,
    offset: 0,
  }, 1)
  assert.deepStrictEqual(Schema.decodeUnknownSync(PrdFrame)(sectionsFrame.state), {
    sections: [{ id: "deposits", title: "Deposits", links: [{ spec: "payments", story: "s4" }] }],
  })

  const orgWatch = { schema: OrgFrame, cell: { kind: "org" as const, org }, area: "identity", key: "" as InstanceKey }
  const normalizedOrg = normalizeCellState(orgWatch, { owners: 1, admins: 0, developers: 1, billers: 0, watched: "Admin", suspended: false })
  assert.deepStrictEqual(Schema.decodeUnknownSync(OrgFrame)(normalizedOrg), { name: "", role: "Admin" })

  const meterWatch = { schema: MeterFrame, cell: { kind: "org" as const, org }, area: "billing", key: "" as InstanceKey }
  const normalizedMeter = normalizeCellState(meterWatch, {
    spent: 4200,
    cap: 20000,
    trialGranted: true,
    trialDays: 12,
    productionUp: false,
    emptyHours: 72,
  })
  const decodedMeter = Schema.decodeUnknownSync(MeterFrame)(normalizedMeter)
  assert.strictEqual(decodedMeter.spentCents, 4200)
  assert.strictEqual(decodedMeter.capCents, 20000)
  assert.strictEqual(decodedMeter.trialDaysLeft, 12)
  assert.deepStrictEqual(decodedMeter.stop, { stopped: true, leftMinutes: 0 })
})
