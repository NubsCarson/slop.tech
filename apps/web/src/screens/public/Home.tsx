// spec/projects/index.md, "Story: Start a project from a prompt"; spec/handoff/index.md, "Story: Connect the agent I already use"
import { Badge, Button, Skeleton, Textarea } from "@repo/ui"
import { useRef, useState } from "react"
import type { ProjectRow } from "../../frames.vibe"
import { Icon } from "../../Icon.tsx"
import { Link } from "../../Link.tsx"
import { navigate } from "../../location.ts"
import type { Viewer } from "../../session.vibe"
import { type AppRuntime, projectsOf, useFrame, valueOf } from "../../shell/watches.ts"
import { to } from "../../shell/where.ts"
import { agentDeeplinks, agentPrompt } from "./agentLinks.ts"
import { AgentMark } from "./AgentMark.tsx"

const statusOf = (project: ProjectRow): { readonly variant: "warning" | "info" | "success"; readonly label: string } => {
  if (project.waiting > 0) return { variant: "warning", label: `${project.waiting} waiting` }
  if (project.running > 0) return { variant: "info", label: `${project.running} running` }
  return { variant: "success", label: "Ready" }
}

const copyPrompt = (text: string) => {
  if (typeof navigator === "undefined" || navigator.clipboard === undefined) return
  void navigator.clipboard.writeText(text).then(undefined, () => undefined)
}

function AgentBar({ draft }: { readonly draft: string }) {
  const prompt = agentPrompt(draft)
  const links = agentDeeplinks(draft)
  return (
    <section aria-labelledby="open-in-agent-heading" className="mx-auto flex w-full max-w-3xl flex-col items-center gap-3">
      <h2 id="open-in-agent-heading" className="text-sm font-medium text-muted-foreground">
        Open in your agent
      </h2>
      <ul className="flex flex-wrap items-center justify-center gap-2.5">
        {links.map((link) => (
          <li key={link.id}>
            <a
              href={link.href}
              onClick={() => copyPrompt(prompt)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground no-underline shadow-sm transition-colors hover:border-input hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <AgentMark agent={link.id} />
              <span>{link.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

function RecentProjects({ runtime, viewer }: { readonly runtime: AppRuntime; readonly viewer: Viewer }) {
  const org = viewer.orgs[0]
  const frame = useFrame(runtime, org ? projectsOf(org.id) : undefined, "missing")
  if (org === undefined) return null
  const raw = valueOf(frame)?.projects
  const recent = raw
    ? [...raw].sort((a, b) => Number(b.waiting > 0) - Number(a.waiting > 0) || b.running - a.running).slice(0, 6)
    : undefined

  return (
    <section aria-labelledby="recent-projects-heading" className="mx-auto flex w-full max-w-3xl flex-col gap-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 id="recent-projects-heading" className="text-sm font-medium text-foreground">
            Recent projects
          </h2>
          {viewer.orgs.length > 1 ? (
            <span className="truncate text-xs text-muted-foreground">{org.name}</span>
          ) : null}
        </div>
        <Link to={to.org(org.id)} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground no-underline transition-colors hover:text-foreground">
          All projects
          <Icon name="arrow" className="size-3" />
        </Link>
      </div>
      {frame.kind === "waiting" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((n) => <Skeleton key={n} className="h-24 rounded-xl" />)}
        </div>
      ) : recent && recent.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recent.map((project) => {
            const status = statusOf(project)
            return (
              <Link
                key={project.id}
                to={to.chat(org.id, project.id)}
                className="group flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 text-foreground no-underline shadow-sm transition-colors hover:border-input hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 truncate font-medium tracking-tight">{project.name}</span>
                  <Icon name="arrow" className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={status.variant} dot>{status.label}</Badge>
                  <span className="truncate font-mono text-xs text-muted-foreground">{project.id}</span>
                </div>
              </Link>
            )
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          No projects yet in {org.name}. Describe what you want to build above to start one.
        </div>
      )}
    </section>
  )
}

export function Home({ runtime, viewer, kept }: { readonly runtime: AppRuntime; readonly viewer: Viewer | undefined; readonly kept: string | undefined }) {
  const [prompt, setPrompt] = useState(kept ?? "")
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const start = () => {
    const text = prompt.trim()
    if (!text) return fieldRef.current?.focus()
    const home = viewer?.orgs[0]
    navigate(home ? `/${encodeURIComponent(home.id)}` : "/signin?mode=join", { kept: { prompt: text } })
  }
  return (
    <div className={`mx-auto flex w-full max-w-4xl flex-col gap-10 ${viewer ? "pt-6 sm:pt-12" : "pt-10 sm:pt-20"}`}>
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-7">
        <div className="flex flex-col items-center gap-3 text-center">
          <h1 className="text-4xl leading-[1.08] font-semibold tracking-tighter text-balance sm:text-5xl">
            What do you want to build?
          </h1>
          <p className="max-w-xl text-base text-balance text-muted-foreground">
            Build, ship, and run apps from your coding agent or start right here.
          </p>
        </div>
        <form
          className="mx-auto flex w-full max-w-2xl flex-col gap-2 rounded-xl border border-input bg-card p-3 shadow-sm transition-shadow focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
          onSubmit={(event) => { event.preventDefault(); start() }}
        >
          <Textarea
            ref={fieldRef}
            aria-label="What do you want to build?"
            placeholder="A booking page for my yoga studio with class passes"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); start() } }}
            className="min-h-26 resize-none border-0 bg-transparent px-1 py-1 text-base focus-visible:ring-0"
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="hidden pl-1 text-xs text-muted-foreground sm:inline">⌘↵ to start</span>
            <Button type="submit" className="ml-auto"><Icon name="arrow" className="size-3.5" />Start</Button>
          </div>
        </form>
        <AgentBar draft={prompt} />
      </section>
      {viewer ? <RecentProjects runtime={runtime} viewer={viewer} /> : null}
    </div>
  )
}
