// spec/handoff/index.md, "Story: Connect the agent I already use"
import { Button } from "@repo/ui"
import type { ReactNode } from "react"
import { Icon } from "../../Icon.tsx"
import { Link } from "../../Link.tsx"
import type { Place } from "../../routes.ts"
import type { Viewer } from "../../session.vibe"
import { to } from "../../shell/where.ts"

interface PublicLayoutProps {
  readonly place: Place
  readonly signinMode: string | null
  readonly viewer: Viewer | undefined
  readonly children: ReactNode
}

const navLink = "text-foreground no-underline hover:text-info aria-[current=page]:font-medium"

export function PublicLayout({ place, signinMode, viewer, children }: PublicLayoutProps) {
  const home = viewer === undefined ? undefined : to.home(viewer)
  return (
    <div className="flex min-h-dvh flex-col bg-background pt-safe-top">
      <header className="flex items-center gap-4 px-4 py-3">
        <Link to="/" aria-label="VibeCloud" className="flex items-center gap-2 px-2 py-0.5 font-semibold tracking-tight text-foreground no-underline">
          <Icon name="cloud" className="size-5.5" />
          <span className="hidden sm:inline">VibeCloud</span>
        </Link>
        <nav aria-label="Site" className="ml-auto flex items-center gap-3 text-sm whitespace-nowrap sm:gap-4 sm:text-base">
          <Link to="/pricing" className={navLink} aria-current={place === "pricing" ? "page" : undefined}>Pricing</Link>
          <Link to="/connect" className={`hidden sm:inline ${navLink}`} aria-current={place === "connect" ? "page" : undefined}>Use your agent</Link>
          {home ? (
            <Button asChild size="sm"><Link to={home}>Open app</Link></Button>
          ) : (
            <>
              <Link to="/signin?mode=in" className={navLink} aria-current={place === "signin" && signinMode !== "join" ? "page" : undefined}>Sign in</Link>
              <Button asChild size="sm"><Link to="/signin?mode=join">Start free</Link></Button>
            </>
          )}
        </nav>
      </header>
      <main className="flex-1 px-4 pt-6 pb-16">{children}</main>
    </div>
  )
}
