// spec/billing/prices.md, "Usage costs what the provider charged plus 20%, rounded down to the cent"; spec/billing/index.md, "The plan is $15 a builder a month and includes $5 of usage for each, and Billing members and reviewers are free"
import { builder, markupPercent, prices } from "./catalog.ts"

export type Dial = "machineHours" | "checkRuns" | "appleMinutes" | "requestsM" | "dbGb" | "cacheGb" | "filesGb" | "domains"
export type Usage = Readonly<Record<Dial, number>> & { readonly postgres: boolean }

type Line = "Machines" | "Checks" | "Apple builds" | "Hosting" | "Cache" | "Custom domains"

interface Uses {
  readonly label: string
  readonly max: number
  readonly step: number
  readonly line: Line
  readonly of: ReadonlyArray<readonly [item: string, each: number, once?: true]>
}

export const dials: Readonly<Record<Dial, Uses>> = {
  machineHours: { label: "Machine hours", max: 500, step: 5, line: "Machines", of: [["Machine, 4 vCPU and 8 GB", 1]] },
  checkRuns: { label: "Check runs", max: 500, step: 10, line: "Checks", of: [["Machine, 8 vCPU and 16 GB", 8 / 60]] },
  appleMinutes: { label: "Apple build minutes", max: 300, step: 5, line: "Apple builds", of: [["Apple build", 1]] },
  requestsM: {
    label: "Visits (millions of requests)", max: 100, step: 1, line: "Hosting",
    of: [["Requests", 1], ["Compute", 5], ["Database requests", 1], ["Database active time", 2.56], ["Database reads", 20], ["Database writes", 1], ["File writes", 0.1], ["File reads", 1], ["Logs", 1.5], ["Log storage", 0.35], ["App", 1, true]],
  },
  dbGb: { label: "GB of database", max: 50, step: 1, line: "Hosting", of: [["Database storage", 1]] },
  cacheGb: { label: "GB of cache", max: 20, step: 1, line: "Cache", of: [["Cache", 1]] },
  filesGb: { label: "GB of files", max: 500, step: 5, line: "Hosting", of: [["Files", 1]] },
  domains: { label: "Custom domains", max: 10, step: 1, line: "Custom domains", of: [["Custom domain", 1]] },
}

const postgres: Uses["of"] = [["CPU", 0.025], ["Memory", 0.5], ["Disk", 1], ["Egress", 1]]

export const none: Usage = { machineHours: 0, checkRuns: 0, appleMinutes: 0, requestsM: 0, dbGb: 0, cacheGb: 0, filesGb: 0, domains: 0, postgres: false }

export const presets: ReadonlyArray<readonly [name: string, per: string, usage: Usage]> = [
  ["First version", "the first month", { ...none, machineHours: 60, checkRuns: 40, appleMinutes: 20, cacheGb: 5 }],
  ["Small app", "a month", { ...none, requestsM: 1, dbGb: 1, filesGb: 10, domains: 1 }],
  ["Busy app", "a month", { ...none, requestsM: 50, dbGb: 8, filesGb: 200, domains: 1 }],
]

const millicentsOf = (item: string) => {
  const found = prices.find((p) => p.item === item)?.millicents
  return typeof found === "number" ? found : 0
}

export const markupOf = (cents: number) => Math.floor((cents * markupPercent) / 100)

export interface Quote {
  readonly lines: ReadonlyArray<{ readonly line: Line; readonly provider: number; readonly pay: number }>
  readonly provider: number
  readonly markup: number
  readonly included: number
  readonly plan: number
  readonly total: number
}

export function quote(usage: Usage): Quote {
  const uses: ReadonlyArray<readonly [Line, Uses["of"], number]> = [
    ...(Object.keys(dials) as Dial[]).map((dial) => [dials[dial].line, dials[dial].of, usage[dial]] as const),
    ["Hosting", postgres, usage.postgres ? 1 : 0],
  ]
  const cents = new Map<Line, number>()
  for (const [line, of, n] of uses) {
    const spent = of.reduce((sum, [item, each, once]) => sum + millicentsOf(item) * (once ? Math.min(n, 1) : n) * each, 0)
    cents.set(line, (cents.get(line) ?? 0) + spent / 1000)
  }
  const lines = [...cents].map(([line, spent]) => {
    const provider = Math.round(spent)
    return { line, provider, pay: provider + markupOf(provider) }
  }).filter((l) => l.provider > 0)
  const provider = lines.reduce((sum, l) => sum + l.provider, 0)
  const markup = lines.reduce((sum, l) => sum + l.pay - l.provider, 0)
  const included = Math.min(builder.includedCents, provider + markup)
  return { lines, provider, markup, included, plan: builder.cents, total: builder.cents + provider + markup - included }
}
