// spec/prd/index.md, "Story: Edit the PRD and keep the specs in step"; spec/prd/index.md, "Story: Follow a link both ways"; spec/prd/index.md, "Story: See whether each rule holds"
import {
  Alert,
  Badge,
  Button,
  Card,
  CodeBlock,
  Disclosure,
  EmptyState,
  Label,
  Textarea,
  useToast,
} from "@repo/ui"
import type { InstanceKey, OrgId, ProjectId } from "@vc/kit"
import { Schema } from "effect"
import { useState } from "react"
import type { Watch } from "../../frames.vibe"
import { Link } from "../../Link.tsx"
import { navigate } from "../../location.ts"
import { attempt } from "../../run.ts"
import { may } from "../../shell/may.ts"
import { useFrame, valueOf } from "../../shell/watches.ts"
import { to, type Where } from "../../shell/where.ts"
import { callTool } from "../../transport.vibe"

const RuleState = Schema.Literals(["proved", "tested", "failing", "unchecked"])
const Drift = Schema.Literals(["ok", "prd", "spec", "both"])

const RuleSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  state: RuleState,
  quint: Schema.optional(Schema.String),
})

const StorySchema = Schema.Struct({
  spec: Schema.String,
  story: Schema.String,
  title: Schema.String,
  drift: Drift,
  rules: Schema.Array(RuleSchema),
})

const SectionSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  body: Schema.String,
  stories: Schema.Array(StorySchema),
  thread: Schema.optional(Schema.Struct({ id: Schema.String, state: Schema.String })),
})

const PrdDetailSchema = Schema.Struct({
  sections: Schema.Array(SectionSchema),
})

type RuleRow = Schema.Schema.Type<typeof RuleSchema>
type StoryRow = Schema.Schema.Type<typeof StorySchema>
type SectionRow = Schema.Schema.Type<typeof SectionSchema>
type PrdDetail = Schema.Schema.Type<typeof PrdDetailSchema>
type DriftKind = Schema.Schema.Type<typeof Drift>
type RuleKind = Schema.Schema.Type<typeof RuleState>

const prdOf = (org: OrgId, project: ProjectId): Watch<PrdDetail> => ({
  schema: PrdDetailSchema,
  cell: { kind: "project", org, project },
  area: "prd",
  key: "" as InstanceKey,
})

const driftLabel: Readonly<Record<DriftKind, { readonly label: string; readonly variant: "success" | "warning" | "info" | "danger" }>> = {
  ok: { label: "in step", variant: "success" },
  prd: { label: "PRD ahead", variant: "warning" },
  spec: { label: "spec ahead", variant: "info" },
  both: { label: "both", variant: "danger" },
}

const ruleVariant: Readonly<Record<RuleKind, "success" | "info" | "danger" | "neutral">> = {
  proved: "success",
  tested: "info",
  failing: "danger",
  unchecked: "neutral",
}

const tally = (rules: ReadonlyArray<RuleRow>): Readonly<Record<RuleKind, number>> => ({
  proved: rules.filter((r) => r.state === "proved").length,
  tested: rules.filter((r) => r.state === "tested").length,
  failing: rules.filter((r) => r.state === "failing").length,
  unchecked: rules.filter((r) => r.state === "unchecked").length,
})

function RuleSummary({ rules }: { readonly rules: ReadonlyArray<RuleRow> }) {
  const counts = tally(rules)
  const label = `${counts.proved} proved, ${counts.tested} tested, ${counts.failing} failing, ${counts.unchecked} unchecked`
  return (
    <span role="img" aria-label={label} className="flex flex-wrap items-center gap-1.5 text-xs">
      {(["failing", "proved", "tested", "unchecked"] as const).filter((k) => counts[k] > 0).map((k) => (
        <Badge key={k} variant={ruleVariant[k]} dot>{counts[k]} {k}</Badge>
      ))}
    </span>
  )
}

function StoryItem({ story, open }: { readonly story: StoryRow; readonly open: boolean }) {
  const drift = driftLabel[story.drift]
  return (
    <div className="flex flex-col gap-2 border-t border-border px-4 py-3 first:border-t-0">
      <Disclosure
        defaultOpen={open}
        summary={(
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-foreground">{story.title}</span>
            <Badge variant={drift.variant}>{drift.label}</Badge>
            <RuleSummary rules={story.rules} />
          </span>
        )}
      >
        <ul aria-label={`Rules of ${story.title}`} className="flex flex-col gap-2 pl-5">
          {story.rules.map((rule) => (
            <li key={rule.id} className="flex flex-col gap-1">
              <span className="flex items-center gap-2 text-sm">
                <Badge variant={ruleVariant[rule.state]} dot>{rule.state}</Badge>
                <span>{rule.title}</span>
              </span>
              {rule.quint ? (
                <Disclosure summary="Quint">
                  <CodeBlock code={rule.quint} language="quint" />
                </Disclosure>
              ) : null}
            </li>
          ))}
        </ul>
        <span className="pl-5 font-mono text-xs text-muted-foreground">spec/{story.spec}/index.md · {story.story}</span>
      </Disclosure>
    </div>
  )
}

interface SectionProps {
  readonly where: Where
  readonly section: SectionRow
  readonly current: boolean
  readonly openStory: string | null
  readonly canBuild: boolean
}

function SectionCard({ where, section, current, openStory, canBuild }: SectionProps) {
  const { toast } = useToast()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(section.body)
  const [body, setBody] = useState(section.body)
  const [busy, setBusy] = useState(false)
  const projectId = where.route.params.project ?? ""
  const ahead = section.stories.filter((s) => s.drift !== "ok")
  const allRules = section.stories.flatMap((s) => s.rules)

  const save = async () => {
    setBusy(true)
    const outcome = await attempt(where.runtime, callTool("prd_editSection", { org: where.org, project: projectId, section: section.id, body: draft }))
    setBusy(false)
    if (outcome.kind === "failed" || outcome.value.kind === "refused") {
      toast({ title: "Could not save the section", variant: "danger" })
      return
    }
    setBody(draft)
    setEditing(false)
    toast({ title: `Saved ${section.title}`, variant: "success" })
  }

  const writeStory = async () => {
    setBusy(true)
    const outcome = await attempt(where.runtime, callTool("prd_writeStory", { org: where.org, project: projectId, section: section.id }))
    setBusy(false)
    if (outcome.kind === "failed" || outcome.value.kind !== "done") {
      toast({ title: "Could not start a thread", variant: "danger" })
      return
    }
    const value = outcome.value.value
    const thread = typeof value === "object" && value !== null && "thread" in value && typeof value.thread === "string" ? value.thread : undefined
    toast({ title: `Writing the story for ${section.title}`, variant: "success" })
    navigate(to.chat(where.org, projectId, thread))
  }

  return (
    <section
      id={`prd-${section.id}`}
      aria-labelledby={`prd-${section.id}-title`}
      aria-current={current ? "true" : undefined}
      className="flex flex-col gap-3 border-b border-border py-6 aria-[current=true]:border-l-2 aria-[current=true]:border-l-info aria-[current=true]:pl-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`prd-${section.id}-title`} className="text-base font-semibold tracking-tight">
          <Link to={`${to.spine(where.org, projectId, "prd")}/${encodeURIComponent(section.id)}`} className="text-foreground no-underline hover:underline">
            {section.title}
          </Link>
        </h2>
        <div className="flex items-center gap-2">
          <RuleSummary rules={allRules} />
          {canBuild && !editing ? <Button size="sm" variant="ghost" onClick={() => { setDraft(body); setEditing(true) }}>Edit</Button> : null}
        </div>
      </div>

      {editing ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <Label htmlFor={`prd-edit-${section.id}`} className="sr-only">{section.title}</Label>
          <Textarea id={`prd-edit-${section.id}`} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="submit" disabled={busy} loading={busy}>Save</Button>
          </div>
        </form>
      ) : (
        <p className={body ? "text-sm leading-relaxed whitespace-pre-wrap" : "text-sm text-muted-foreground"}>{body || "Nothing written yet."}</p>
      )}

      {ahead.length > 0 ? (
        <Alert variant="warn">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{ahead.length === 1 ? "1 story is" : `${ahead.length} stories are`} out of step with the spec.</span>
            {section.thread ? (
              <Link to={to.chat(where.org, projectId, section.thread.id)}>Open thread</Link>
            ) : canBuild ? (
              <Button size="sm" disabled={busy} onClick={() => void writeStory()}>Write the story</Button>
            ) : null}
          </div>
        </Alert>
      ) : section.stories.length === 0 && canBuild ? (
        <div>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void writeStory()}>Write the story</Button>
        </div>
      ) : null}

      {section.stories.length > 0 ? (
        <Card className="gap-0 p-0">
          {section.stories.map((story) => (
            <StoryItem key={`${story.spec}:${story.story}`} story={story} open={openStory === story.story} />
          ))}
        </Card>
      ) : null}
    </section>
  )
}

export function PrdScreen({ where }: { readonly where: Where }) {
  const projectId = (where.route.params.project ?? "") as ProjectId
  const canBuild = may(where.orgFrame?.role, "build")
  const live = useFrame(where.runtime, projectId ? prdOf(where.org, projectId) : undefined, "missing")
  const detail = valueOf(live)
  const sections = detail?.sections ?? []
  const current = where.route.params.section
  const openStory = where.route.query.get("story")
  const allRules = sections.flatMap((s) => s.stories.flatMap((st) => st.rules))

  if (live.kind === "waiting") return <EmptyState title="Loading the PRD" />
  if (sections.length === 0) {
    return <EmptyState title="No PRD yet. A project started from a prompt writes its first section." />
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <nav aria-label="PRD sections" className="flex flex-wrap gap-1">
          {sections.map((s) => (
            <Link
              key={s.id}
              to={`${to.spine(where.org, projectId, "prd")}/${encodeURIComponent(s.id)}`}
              aria-current={s.id === current ? "page" : undefined}
              className="rounded-md px-2 py-1 text-xs text-muted-foreground no-underline hover:bg-muted aria-[current=page]:bg-accent aria-[current=page]:text-foreground"
            >
              {s.title}
            </Link>
          ))}
        </nav>
        <RuleSummary rules={allRules} />
      </div>
      {sections.map((section) => (
        <SectionCard
          key={section.id}
          where={where}
          section={section}
          current={section.id === current}
          openStory={openStory}
          canBuild={canBuild}
        />
      ))}
    </div>
  )
}
