// spec/identity/index.md, "Story: Work as a team"; spec/handoff/index.md, "Story: Connect the agent I already use"
import { EmptyState } from "@repo/ui"
import type { OrgId, ProjectId } from "@vc/kit"
import { Stream } from "effect"
import type { ReactNode } from "react"
import { Icon } from "./Icon.tsx"
import { Link } from "./Link.tsx"
import { useLive } from "./live.ts"
import { type Here, type Kept, navigate, useHere } from "./location.ts"
import { awaited, type Route } from "./routes.ts"
import { isCode } from "./screens/public/code.ts"
import { BadCode, Device, EnterCode } from "./screens/public/Device.tsx"
import { Connect } from "./screens/public/Connect.tsx"
import { Home } from "./screens/public/Home.tsx"
import { Pricing } from "./screens/public/Pricing.tsx"
import { PublicLayout } from "./screens/public/PublicLayout.tsx"
import { type Mode, SignIn } from "./screens/public/SignIn.tsx"
import { Start } from "./screens/public/Start.tsx"
import { type Viewer, viewer as viewerStream } from "./session.vibe"
import { Settle } from "./Settle.tsx"
import { Outline } from "./shell/Outline.tsx"
import { PersonShell, Shell } from "./shell/Shell.tsx"
import { type AppRuntime, runningFacts, sectionFacts } from "./shell/watches.ts"
import { to } from "./shell/where.ts"

const modeOf = (route: Route): Mode => (route.query.get("mode") === "join" ? "join" : "in")

function NotFound({ viewer }: { readonly viewer: Viewer | undefined }) {
  return (
    <EmptyState title="Not found">
      <Link to={viewer ? to.home(viewer) : "/"}>{viewer ? "Your projects" : "Home"}</Link>
    </EmptyState>
  )
}

function SignInPage({ runtime, viewer, route, kept }: { readonly runtime: AppRuntime; readonly viewer: Viewer | undefined; readonly route: Route; readonly kept: Kept }) {
  const code = route.query.get("code")
  const back = route.query.get("back")
  if (code !== null) return isCode(code) ? <Device runtime={runtime} viewer={viewer} code={code} back={back} kept={kept} /> : <BadCode />
  if (route.query.get("device") !== null) return <EnterCode back={back} kept={kept} />
  if (viewer) {
    const home = to.home(viewer)
    return <Settle runtime={runtime} id={`home${home}`} facts={() => Stream.make({ home })} />
  }
  const mode = modeOf(route)
  const entered = (who: Viewer) => navigate(mode === "join" ? "/start" : to.home(who), { replace: true, kept })
  return <SignIn runtime={runtime} mode={mode} kept={kept} onEntered={entered} />
}

function PublicPage({ runtime, viewer, route, here }: { readonly runtime: AppRuntime; readonly viewer: Viewer | undefined; readonly route: Route; readonly here: Here }) {
  if (route.place === "home") return <Home viewer={viewer} kept={here.kept.prompt} />
  if (route.place === "pricing") return <Pricing viewer={viewer} />
  if (route.place === "connect") return <Connect agent={route.query.get("agent")} />
  if (route.place === "start") {
    return viewer
      ? <Start agent={route.query.get("agent")} kept={here.kept} />
      : <SignIn runtime={runtime} mode="join" kept={here.kept} onEntered={() => undefined} />
  }
  return <SignInPage runtime={runtime} viewer={viewer} route={route} kept={here.kept} />
}

function Bare({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background pt-safe-top">
      <header className="flex items-center px-4 py-3">
        <Link to="/" aria-label="VibeCloud" className="flex items-center gap-2 px-2 py-0.5 font-semibold tracking-tight text-foreground no-underline">
          <Icon name="cloud" className="size-5.5" />
        </Link>
      </header>
      <main className="flex-1 px-4 pt-6 pb-16">{children}</main>
    </div>
  )
}

const orgFor = (route: Route, viewer: Viewer): OrgId | undefined =>
  route.params.org !== undefined ? (route.params.org as OrgId) : viewer.orgs[0]?.id

function AppPage({ runtime, viewer, route, here }: { readonly runtime: AppRuntime; readonly viewer: Viewer; readonly route: Route; readonly here: Here }) {
  if (route.place === "staff" && !viewer.staff) {
    return <PublicLayout place={route.place} signinMode={null} viewer={viewer}><NotFound viewer={viewer} /></PublicLayout>
  }
  const org = orgFor(route, viewer)
  if (org === undefined) return <PersonShell runtime={runtime} viewer={viewer} route={route}><Outline route={route} /></PersonShell>
  const waits = awaited(route, here.hash)
  return (
    <Shell key={org} runtime={runtime} viewer={viewer} route={route} org={org} href={here.href}>
      {waits !== undefined && waits.fact !== "home" ? (
        <Settle
          runtime={runtime}
          id={`${waits.fact}/${waits.org}/${waits.project}`}
          facts={() => (waits.fact === "running" ? runningFacts : sectionFacts)(waits.org as OrgId, waits.project as ProjectId)}
        />
      ) : null}
      <Outline route={route} />
    </Shell>
  )
}

function Page({ runtime, viewer, here }: { readonly runtime: AppRuntime; readonly viewer: Viewer | undefined; readonly here: Here }) {
  const route = here.route
  if (route === undefined) return <PublicLayout place="home" signinMode={null} viewer={viewer}><NotFound viewer={viewer} /></PublicLayout>
  const signIn = <SignIn runtime={runtime} mode="in" kept={here.kept} onEntered={() => undefined} />
  if (route.shell === "bare") return <Bare>{route.who === "person" && !viewer ? signIn : <Outline route={route} />}</Bare>
  if (route.shell !== "public" && viewer) return <AppPage runtime={runtime} viewer={viewer} route={route} here={here} />
  const layout = (page: ReactNode) => <PublicLayout place={route.place} signinMode={route.query.get("mode")} viewer={viewer}>{page}</PublicLayout>
  return layout(route.who === "person" ? signIn : <PublicPage runtime={runtime} viewer={viewer} route={route} here={here} />)
}

export function App({ runtime }: { readonly runtime: AppRuntime }) {
  const here = useHere()
  const viewer = useLive(runtime, "viewer", () => viewerStream)
  if (viewer.kind === "waiting") return null
  const who = viewer.kind === "value" ? viewer.value : undefined
  const title = here.route?.title ? `${here.route.title} · VibeCloud` : "VibeCloud"
  return (
    <>
      <title>{title}</title>
      <Page runtime={runtime} viewer={who} here={here} />
    </>
  )
}
