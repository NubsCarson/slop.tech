// spec/chat/index.md, "Story: See what is running"; spec/chat/index.md, "Story: Decide what waits on me"; spec/billing/index.md, "Story: Never be surprised by a bill"
import { EmptyState } from "@repo/ui"
import type { OrgId } from "@vc/kit"
import { type ReactNode, useId, useState } from "react"
import { Link } from "../Link.tsx"
import type { Route } from "../routes.ts"
import type { Viewer } from "../session.vibe"
import { Banner } from "./banner/Banner.tsx"
import { BellDrawer, RunningDrawer } from "./Drawers.tsx"
import { may } from "./may.ts"
import { Rail } from "./Rail.tsx"
import { TabBar, TopBar } from "./TopBar.tsx"
import { type AppRuntime, meterOf, orgOf, projectsOf, useFrame, waitingOf } from "./watches.ts"
import { to, type Where } from "./where.ts"

interface ShellProps {
  readonly runtime: AppRuntime
  readonly viewer: Viewer
  readonly route: Route
  readonly org: OrgId
  readonly href: string
  readonly children: ReactNode
}

type Open = { readonly drawer: "running" | "bell"; readonly at: string } | undefined

const valueOf = <A, E>(live: { readonly kind: "waiting" } | { readonly kind: "value"; readonly value: A } | { readonly kind: "failed"; readonly error: E }) =>
  live.kind === "value" ? live.value : undefined

export function Shell({ runtime, viewer, route, org, href, children }: ShellProps) {
  const railId = useId()
  const [open, setOpen] = useState<Open>(undefined)
  const orgLive = useFrame(runtime, orgOf(org))
  const projects = valueOf(useFrame(runtime, projectsOf(org)))?.projects
  const meter = valueOf(useFrame(runtime, meterOf(org)))
  const waiting = valueOf(useFrame(runtime, waitingOf(viewer.id)))?.waiting
  const where: Where = {
    runtime, viewer, route, org,
    orgFrame: valueOf(orgLive),
    projects,
    project: projects?.find((p) => p.id === route.params.project),
  }
  const showing = open?.at === href ? open.drawer : undefined
  const toggle = (drawer: "running" | "bell") => (next: boolean) => setOpen(next ? { drawer, at: href } : undefined)
  const missing = orgLive.kind === "failed" || (projects !== undefined && route.params.project !== undefined && where.project === undefined)
  return (
    <div className="flex h-dvh overflow-hidden pt-safe-top">
      <aside aria-label="Navigation" className="hidden w-60 shrink-0 border-r border-border lg:flex lg:flex-col">
        <Rail where={where} meter={meter} sheet={false} />
      </aside>
      <div
        id={railId}
        popover="auto"
        aria-label="Navigation"
        className="fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-72 max-w-[86vw] border-r border-border p-0 pt-safe-top shadow-md backdrop:bg-foreground/40 lg:hidden"
      >
        <Rail where={where} meter={meter} sheet />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TopBar where={where} railId={railId} meter={meter} waiting={waiting?.length} openRunning={() => toggle("running")(true)} openBell={() => toggle("bell")(true)} />
        <Banner meter={meter} billing={may(where.orgFrame?.role, "billing") ? to.orgPlace(org, "billing") : undefined} />
        <main id="view" className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 pb-12 md:pt-8 md:pb-16">
          {missing ? (
            <EmptyState title="Not found">
              <Link to={to.org(viewer.orgs[0]?.id ?? org)}>Your projects</Link>
            </EmptyState>
          ) : children}
        </main>
        <TabBar where={where} />
      </div>
      <RunningDrawer where={where} open={showing === "running"} onOpenChange={toggle("running")} />
      <BellDrawer where={where} waiting={waiting} open={showing === "bell"} onOpenChange={toggle("bell")} />
    </div>
  )
}
