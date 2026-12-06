// spec/chat/index.md, "Story: Talk to one chat per project"; spec/chat/index.md, "Story: See what is running"; spec/chat/index.md, "Story: Decide what waits on me"; spec/checks/index.md, "Story: Check every change"; spec/swarm/index.md, "Story: Give a goal and let it run"; spec/handoff/index.md, "Story: Start on my computer, continue in the browser"
import {
  Alert,
  Badge,
  Button,
  Card,
  CodeBlock,
  CopyButton,
  DiffView,
  Disclosure,
  EmptyState,
  Label,
  Progress,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useToast,
} from "@repo/ui"
import type { InstanceKey, OrgId, ProjectId, ThreadId } from "@vc/kit"
import { Schema } from "effect"
import { useState } from "react"
import type { Watch } from "../../frames.vibe"
import { Link } from "../../Link.tsx"
import { attempt } from "../../run.ts"
import { may } from "../../shell/may.ts"
import { useFrame, valueOf } from "../../shell/watches.ts"
import { to, type Where } from "../../shell/where.ts"
import { callTool } from "../../transport.vibe"

const ThreadState = Schema.Literals(["working", "waiting", "review", "done"])

const CheckStageSchema = Schema.Struct({
  name: Schema.String,
  state: Schema.Literals(["ok", "run", "fail", "wait", "off"]),
  secs: Schema.optional(Schema.Number),
})

const MessageSchema = Schema.Struct({
  id: Schema.String,
  from: Schema.Literals(["user", "agent", "system"]),
  text: Schema.String,
  mode: Schema.optional(Schema.Literals(["plan", "build"])),
})

const ThreadSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  state: ThreadState,
  harness: Schema.optional(Schema.String),
  where: Schema.optional(Schema.String),
  conflict: Schema.optional(Schema.Boolean),
  asleepDevice: Schema.optional(Schema.String),
  previewUrl: Schema.optional(Schema.String),
  diffFilename: Schema.optional(Schema.String),
  diff: Schema.optional(Schema.String),
  checkLog: Schema.optional(Schema.String),
  stages: Schema.optional(Schema.Array(CheckStageSchema)),
  messages: Schema.optional(Schema.Array(MessageSchema)),
})

const SwarmGoalSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  done: Schema.Number,
  total: Schema.Number,
  running: Schema.Boolean,
})

const ChatFrameSchema = Schema.Struct({
  autoMerge: Schema.optional(Schema.Boolean),
  goal: Schema.optional(SwarmGoalSchema),
  threads: Schema.Array(ThreadSchema),
})

type Thread = Schema.Schema.Type<typeof ThreadSchema>
type ChatMessage = Schema.Schema.Type<typeof MessageSchema>
type ChatFrame = Schema.Schema.Type<typeof ChatFrameSchema>

const chatOf = (org: OrgId, project: ProjectId, thread: ThreadId): Watch<ChatFrame> => ({
  schema: ChatFrameSchema,
  cell: { kind: "thread", org, project, thread },
  area: "chat",
  key: "" as InstanceKey,
})

const stageBadgeVariant = (state: "ok" | "run" | "fail" | "wait" | "off") => {
  switch (state) {
    case "ok": return "success" as const
    case "run": return "info" as const
    case "fail": return "danger" as const
    case "wait": return "warning" as const
    case "off": return "neutral" as const
  }
}

const threadBadgeVariant = (state: Thread["state"]) => {
  switch (state) {
    case "working": return "info" as const
    case "waiting": return "warning" as const
    case "review": return "success" as const
    case "done": return "neutral" as const
  }
}

function ThreadGroup({ label, items, activeId, org, projectId }: {
  readonly label: string
  readonly items: ReadonlyArray<Thread>
  readonly activeId: string | undefined
  readonly org: OrgId
  readonly projectId: string
}) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      <span className="px-2 text-xs font-medium text-muted-foreground">{label}</span>
      {items.map((thread) => (
        <Link
          key={thread.id}
          to={to.chat(org, projectId, thread.id)}
          aria-current={thread.id === activeId ? "page" : undefined}
          className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm text-foreground no-underline hover:bg-muted aria-[current=page]:bg-accent aria-[current=page]:font-medium"
        >
          <span className="min-w-0 flex-1 truncate">{thread.title}</span>
          <Badge variant={threadBadgeVariant(thread.state)} dot>{thread.state}</Badge>
        </Link>
      ))}
    </div>
  )
}

function InspectionPanel({ thread, defaultTab }: { readonly thread: Thread; readonly defaultTab: string }) {
  const stages = thread.stages ?? []
  return (
    <Card className="flex flex-col gap-4 p-4">
      <Tabs defaultValue={defaultTab} variant="segmented">
        <TabsList aria-label="Inspect thread">
          <TabsTrigger value="changes">Changes</TabsTrigger>
          <TabsTrigger value="checks">Checks</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>

        <TabsContent value="changes" className="pt-2">
          {thread.diff ? (
            <DiffView filename={thread.diffFilename ?? "changes.diff"} diff={thread.diff} showLineNumbers />
          ) : (
            <EmptyState title="No file changes yet" />
          )}
        </TabsContent>

        <TabsContent value="checks" className="flex flex-col gap-3 pt-2">
          {stages.length === 0 ? (
            <EmptyState title="No checks have run on this thread yet" />
          ) : (
            <div className="flex flex-col gap-2">
              {stages.map((stage) => (
                <div key={stage.name} className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
                  <span className="font-medium">{stage.name}</span>
                  <div className="flex items-center gap-2">
                    {stage.secs !== undefined ? <span className="text-xs text-muted-foreground tabular-nums">{stage.secs}s</span> : null}
                    <Badge variant={stageBadgeVariant(stage.state)} dot>{stage.state}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
          {thread.checkLog ? <CodeBlock code={thread.checkLog} language="log" showLineNumbers /> : null}
        </TabsContent>

        <TabsContent value="preview" className="flex flex-col gap-3 pt-2">
          {thread.previewUrl ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted px-3 py-2">
                <a href={`https://${thread.previewUrl}`} target="_blank" rel="noopener noreferrer" className="truncate font-mono text-xs">
                  {thread.previewUrl}
                </a>
                <CopyButton value={`https://${thread.previewUrl}`} label="Copy preview URL" />
              </div>
              <Button asChild size="sm" variant="outline" className="w-fit">
                <a href={`https://${thread.previewUrl}`} target="_blank" rel="noopener noreferrer">Open preview</a>
              </Button>
            </div>
          ) : (
            <EmptyState title="Preview appears after checks pass" />
          )}
        </TabsContent>
      </Tabs>
    </Card>
  )
}

export function ChatScreen({ where }: { readonly where: Where }) {
  const { toast } = useToast()
  const project = where.project
  const projectId = (project?.id ?? where.route.params.project ?? "") as ProjectId
  const canBuild = may(where.orgFrame?.role, "build")
  const threadId = (where.route.params.thread ?? "main") as ThreadId
  const live = valueOf(useFrame(where.runtime, projectId ? chatOf(where.org, projectId, threadId) : undefined, "missing"))

  const [mode, setMode] = useState<"plan" | "build">("build")
  const [draft, setDraft] = useState("")
  const [busy, setBusy] = useState(false)
  const [localMessages, setLocalMessages] = useState<Readonly<Record<string, ReadonlyArray<ChatMessage>>>>({})
  const [autoMergeOverride, setAutoMergeOverride] = useState<boolean | undefined>(undefined)
  const [goalStopped, setGoalStopped] = useState(false)
  const [rebasedIds, setRebasedIds] = useState<ReadonlyArray<string>>([])
  const [handedOffIds, setHandedOffIds] = useState<ReadonlyArray<string>>([])

  const fallbackThread: Thread = {
    id: "root",
    title: project?.name ?? "Coordinator",
    state: "working",
    messages: [],
  }
  const threads = live && live.threads.length > 0 ? live.threads : [fallbackThread]
  const active = threads.find((t) => t.id === where.route.params.thread) ?? threads[0] ?? fallbackThread
  const autoMerge = autoMergeOverride ?? live?.autoMerge ?? false
  const readyThreads = threads.filter((t) => t.state === "review" && !t.conflict)
  const workingThreads = threads.filter((t) => t.state === "working")
  const waitingThreads = threads.filter((t) => t.state === "waiting")
  const reviewThreads = threads.filter((t) => t.state === "review")
  const doneThreads = threads.filter((t) => t.state === "done")

  const messages: ReadonlyArray<ChatMessage> = [...(active.messages ?? []), ...(localMessages[active.id] ?? [])]
  const showConflict = active.conflict === true && !rebasedIds.includes(active.id)
  const showHandoff = active.asleepDevice !== undefined && !handedOffIds.includes(active.id)
  const defaultPanel = where.route.query.get("panel") === "checks" ? "checks" : where.route.query.get("panel") === "preview" ? "preview" : "changes"

  const sendMessage = async () => {
    const text = draft.trim()
    if (!text || !canBuild) return
    setBusy(true)
    const tool = active.id === "root" ? "chat_startThread" : "chat_steer"
    const outcome = await attempt(where.runtime, callTool(tool, {
      org: where.org,
      project: projectId,
      thread: active.id,
      mode,
      message: text,
    }))
    setBusy(false)
    if (outcome.kind === "failed" || outcome.value.kind === "refused") {
      toast({ title: "Could not send message", variant: "danger" })
      return
    }
    const nextMsg: ChatMessage = { id: `local-${messages.length + 1}`, from: "user", text, mode }
    setLocalMessages((prev) => ({ ...prev, [active.id]: [...(prev[active.id] ?? []), nextMsg] }))
    setDraft("")
  }

  const runAction = async (tool: string, input: Record<string, unknown>, successMessage: string, after?: () => void) => {
    setBusy(true)
    const outcome = await attempt(where.runtime, callTool(tool, { org: where.org, project: projectId, ...input }))
    setBusy(false)
    if (outcome.kind === "failed" || outcome.value.kind === "refused") {
      toast({ title: "Action could not be completed", variant: "danger" })
      return
    }
    after?.()
    toast({ title: successMessage, variant: "success" })
  }

  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)_24rem]">
      <aside aria-label="Threads" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-3">
        <ThreadGroup label="Working" items={workingThreads} activeId={active.id} org={where.org} projectId={projectId} />
        <ThreadGroup label="Waiting on you" items={waitingThreads} activeId={active.id} org={where.org} projectId={projectId} />
        <ThreadGroup label="Ready for review" items={reviewThreads} activeId={active.id} org={where.org} projectId={projectId} />
        {doneThreads.length > 0 ? (
          <Disclosure summary={`Done (${doneThreads.length})`}>
            <ThreadGroup label="" items={doneThreads} activeId={active.id} org={where.org} projectId={projectId} />
          </Disclosure>
        ) : null}
      </aside>

      <section aria-label={active.title} className="flex min-w-0 flex-col gap-4">
        {live?.goal ? (
          <Card className="gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <strong className="text-sm">{live.goal.title}</strong>
                <Badge variant={goalStopped || !live.goal.running ? "neutral" : "info"} dot>
                  {goalStopped || !live.goal.running ? "Stopped" : `${live.goal.done} of ${live.goal.total}`}
                </Badge>
              </div>
              {canBuild && live.goal.running && !goalStopped ? (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => void runAction("swarm_stopGoal", { goal: live.goal?.id }, "Swarm goal stopped", () => setGoalStopped(true))}
                >
                  Stop goal
                </Button>
              ) : null}
            </div>
            <Progress value={live.goal.done} max={Math.max(1, live.goal.total)} aria-label="Swarm goal progress" />
          </Card>
        ) : null}

        {showHandoff ? (
          <Alert variant="info">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{active.asleepDevice} went to sleep while working on this thread.</span>
              {canBuild ? (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void runAction("handoff_handOff", { thread: active.id }, "Continuing in the cloud", () => setHandedOffIds((prev) => [...prev, active.id]))}
                >
                  Continue in the cloud
                </Button>
              ) : null}
            </div>
          </Alert>
        ) : null}

        {showConflict ? (
          <Alert variant="warn">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>This branch has a merge conflict with main.</span>
              {canBuild ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void runAction("chat_rebase", { thread: active.id }, "Rebase started", () => setRebasedIds((prev) => [...prev, active.id]))}
                >
                  Rebase
                </Button>
              ) : null}
            </div>
          </Alert>
        ) : null}

        <Card className="flex min-h-72 flex-1 flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-base font-semibold">{active.title}</h2>
              <Badge variant={threadBadgeVariant(active.state)} dot>{active.state}</Badge>
            </div>
            {active.harness ? <span className="text-xs text-muted-foreground">{active.harness}{active.where ? ` · ${active.where}` : ""}</span> : null}
          </div>

          <div className="flex flex-1 flex-col gap-3">
            {messages.length === 0 ? (
              <EmptyState title="Describe what to build or plan next" />
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={msg.from === "user" ? "ml-auto max-w-[85%] rounded-lg bg-accent px-3.5 py-2.5 text-sm text-accent-foreground" : "max-w-[90%] rounded-lg bg-muted px-3.5 py-2.5 text-sm text-foreground"}
                >
                  {msg.mode ? <span className="mb-1 block text-xs text-muted-foreground">{msg.mode === "plan" ? "Plan" : "Build"}</span> : null}
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div className="flex items-center gap-2">
              <Switch
                id="chat-auto-merge"
                checked={autoMerge}
                disabled={!canBuild || busy}
                onCheckedChange={(checked) => void runAction("chat_setAutoMerge", { enabled: checked }, checked ? "Auto-merge enabled" : "Auto-merge disabled", () => setAutoMergeOverride(checked))}
              />
              <Label htmlFor="chat-auto-merge" className="text-xs text-muted-foreground">Auto-merge when checks pass</Label>
            </div>
            {canBuild ? (
              <div className="flex flex-wrap items-center gap-2">
                {readyThreads.length > 1 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void runAction("chat_mergeReady", {}, `Merged ${readyThreads.length} ready threads`)}
                  >
                    Merge all ready ({readyThreads.length})
                  </Button>
                ) : null}
                {active.state === "review" && !showConflict ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => void runAction("chat_mergeThread", { thread: active.id }, `Merged ${active.title}`)}
                  >
                    Merge
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </Card>

        {canBuild ? (
          <Card className="gap-3 p-3">
            <Tabs value={mode} variant="segmented" onValueChange={(v) => setMode(v as "plan" | "build")}>
              <TabsList aria-label="Composer mode">
                <TabsTrigger value="plan">Plan</TabsTrigger>
                <TabsTrigger value="build">Build</TabsTrigger>
              </TabsList>
            </Tabs>
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void sendMessage()
              }}
            >
              <Textarea
                aria-label="Message coordinator"
                placeholder={mode === "plan" ? "Ask the coordinator to plan changes before editing…" : "Tell the coordinator what to build…"}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <div className="flex justify-end">
                <Button type="submit" disabled={busy || draft.trim().length === 0} loading={busy}>
                  {mode === "plan" ? "Send plan" : "Send"}
                </Button>
              </div>
            </form>
          </Card>
        ) : null}
      </section>

      <InspectionPanel key={active.id} thread={active} defaultTab={defaultPanel} />
    </div>
  )
}
